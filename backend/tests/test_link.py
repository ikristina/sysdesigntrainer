# The browser <-> backend <-> MCP loop: state pushed over /ws is what the tools read,
# and write tools send a command back down the socket.
import anyio
import pytest
from fastapi import WebSocketDisconnect
from fastapi.testclient import TestClient
from mcp.server.mcpserver.exceptions import ToolError

from app.main import app
from app.tools import link, mcp

STATE = {
    "design": {"version": 1, "nodes": [{"id": "svc", "type": "service", "params": {"replicas": 2}}, {"id": "r1", "type": "region", "params": {}}], "edges": []},
    "sketch": {"view": "sketch", "elements": [{"id": "a", "type": "rectangle", "label": "API", "customData": {"blockType": "service"}}]},
    "running": True,
    "global": {"p99Ms": 42},
}


@pytest.fixture(scope="module")
def client():
    # One client for the module: the MCP session manager can only start once per process.
    with TestClient(app) as c:
        yield c


def call(client: TestClient, name: str, args: dict | None = None):
    # Run the tool on the app's event loop, the same loop the websocket lives on.
    return client.portal.call(mcp.call_tool, name, args or {})


def test_tools_without_app_open_explain_why(client):
    with pytest.raises(ToolError, match="isn't open"):
        call(client, "get_design")


def test_mirror_and_commands(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "state", "state": STATE})
        client.portal.call(_wait_for_state)
        assert call(client, "get_design").structured_content["nodes"][0]["id"] == "svc"
        assert "design" not in call(client, "get_metrics").structured_content
        assert "sketch" not in call(client, "get_metrics").structured_content
        assert call(client, "get_sketch").structured_content["elements"][0]["label"] == "API"

        call(client, "kill_node", {"id": "svc"})
        assert ws.receive_json() == {"op": "kill_node", "args": {"id": "svc"}}
        call(client, "kill_replica", {"id": "svc"})
        assert ws.receive_json() == {"op": "kill_replica", "args": {"id": "svc", "count": 1}}
        call(client, "partition_region", {"id": "r1"})
        assert ws.receive_json() == {"op": "partition_region", "args": {"id": "r1"}}

        with pytest.raises(ToolError, match="No node"):
            call(client, "kill_node", {"id": "nope"})
        with pytest.raises(ToolError, match="not a region"):
            call(client, "partition_region", {"id": "svc"})
        with pytest.raises(ToolError, match="not a single-primary SQL DB"):
            call(client, "kill_primary", {"id": "svc"})
        with pytest.raises(ToolError, match="no read replica"):
            call(client, "promote_replica", {"id": "svc"})
        with pytest.raises(ToolError, match="no replicas"):
            call(client, "kill_replica", {"id": "r1"})
        with pytest.raises(ToolError, match="no replicas"):
            call(client, "restore_replica", {"id": "r1"})
        with pytest.raises(ToolError, match=r"1\.\.2"):
            call(client, "kill_replica", {"id": "svc", "count": 3})
        with pytest.raises(ToolError, match="rps"):
            call(client, "set_traffic", {"rps": 0})
        with pytest.raises(ToolError, match="followers"):
            call(client, "set_traffic", {"followers": -1})


async def _wait_for_state():
    with anyio.fail_after(2):
        while link.state is None:
            await anyio.sleep(0.01)


LESSON = {
    "id": "demo", "variants": [{"id": "a"}, {"id": "b"}], "steps": ["requirements", "design"],
    "step": 0, "step_name": "requirements", "_hints": ["q?", "direction", "answer"],
}


def test_lesson_tools(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "state", "state": {**STATE, "lesson": None}})
        client.portal.call(_wait_for, lambda: link.state.get("lesson", 1) is None)
        with pytest.raises(ToolError, match="No lesson"):
            call(client, "get_lesson")

        ws.send_json({"type": "state", "state": {**STATE, "lesson": LESSON}})
        client.portal.call(_wait_for, lambda: link.state.get("lesson"))
        assert "_hints" not in call(client, "get_lesson").structured_content

        assert call(client, "give_hint", {"level": 2}).structured_content["result"] == "direction"
        assert ws.receive_json() == {"op": "give_hint", "args": {"level": 2}}
        with pytest.raises(ToolError, match="level"):
            call(client, "give_hint", {"level": 4})

        call(client, "set_requirements", {"variant_id": "b", "rps": 500})
        assert ws.receive_json()["args"] == {
            "variant_id": "b", "requirements": None, "rps": 500, "read_ratio": None,
            "p99_ms": None, "error_pct": None, "max_cost_hr": None,
        }
        with pytest.raises(ToolError, match="No variant"):
            call(client, "set_requirements", {"variant_id": "zzz"})

        call(client, "advance_step")
        assert ws.receive_json() == {"op": "advance_step", "args": {}}
        ws.send_json({"type": "state", "state": {**STATE, "lesson": {**LESSON, "step": 1, "step_name": "design"}}})
        client.portal.call(_wait_for, lambda: link.state["lesson"]["step"] == 1)
        with pytest.raises(ToolError, match="last step"):
            call(client, "advance_step")


def test_get_quiz(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "state", "state": {**STATE, "quiz": None}})
        client.portal.call(_wait_for, lambda: link.state.get("quiz", 1) is None)
        assert call(client, "get_quiz").structured_content == {"on_screen": None, "misses": []}
        quiz = {"topic": "Caching", "number": 2, "of": 8, "question": "Which redirect?", "picked": None}
        miss = {"topic": "Caching", "q": "Which redirect?", "picked": "301", "answer": "302", "at": "2026-11-24T10:00:00Z"}
        ws.send_json({"type": "state", "state": {**STATE, "quiz": quiz, "quiz_misses": [miss]}})
        client.portal.call(_wait_for, lambda: link.state.get("quiz"))
        assert call(client, "get_quiz").structured_content == {"on_screen": quiz, "misses": [miss]}


COMPARE = {
    "id": "x", "scenarios": [{"id": "steady", "label": "Steady", "seconds": 30}],
    "_hints": ["question", "direction", "near-answer"], "verdict": "",
}


def test_compare_tools(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "state", "state": {**STATE, "compare": None}})
        client.portal.call(_wait_for, lambda: link.state.get("compare", 1) is None)
        with pytest.raises(ToolError, match="compare view"):
            call(client, "get_compare")

        ws.send_json({"type": "state", "state": {**STATE, "compare": COMPARE}})
        client.portal.call(_wait_for, lambda: link.state.get("compare"))
        assert "_hints" not in call(client, "get_compare").structured_content
        call(client, "run_scenario", {"scenario_id": "steady"})
        assert ws.receive_json() == {"op": "run_scenario", "args": {"id": "steady"}}
        with pytest.raises(ToolError, match="No scenario"):
            call(client, "run_scenario", {"scenario_id": "nope"})
        assert call(client, "give_hint", {"level": 1}).structured_content["result"] == "question"


async def _wait_for(ready):
    with anyio.fail_after(2):
        while not ready():
            await anyio.sleep(0.01)


def test_rejects_other_websites(client):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws", headers={"origin": "https://evil.example"}):
            pass
    with client.websocket_connect("/ws", headers={"origin": "http://localhost:5173"}):
        pass


def test_lesson_notes_round_trip_on_disk(client, tmp_path, monkeypatch):
    from app import solutions
    monkeypatch.setattr(solutions, "DIR", tmp_path)
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "load_notes", "lesson": "url-shortener", "variant": "read-heavy"})
        assert ws.receive_json() == {"op": "notes", "args": {"lesson": "url-shortener", "variant": "read-heavy", "notes": None, "mtime": None}}
        sections = [{"key": "estimation", "title": "Estimation", "text": "100M URLs\n## not a section"},
                    {"key": "design", "title": "Design", "text": "  "},
                    {"key": "solution", "title": "Solution notes", "text": "cache + SQL"}]
        ws.send_json({"type": "save_notes", "lesson": "url-shortener", "variant": "read-heavy", "title": "URL Shortener", "sections": sections})
        ws.send_json({"type": "load_notes", "lesson": "url-shortener", "variant": "read-heavy"})
        assert ws.receive_json()["args"]["notes"] == {"estimation": "100M URLs\n## not a section", "solution": "cache + SQL"}
        assert (tmp_path / "url-shortener.read-heavy.md").read_text().startswith("# URL Shortener\n")
        ws.send_json({"type": "load_notes", "lesson": "url-shortener", "variant": "write-heavy"})  # its own notes: none yet
        assert ws.receive_json()["args"]["notes"] is None
        ws.send_json({"type": "save_notes", "lesson": "../../etc/x", "variant": "v", "title": "", "sections": sections})  # ignored
        ws.send_json({"type": "save_notes", "lesson": "url-shortener", "variant": "../x", "title": "", "sections": sections})  # ignored
    assert [p.name for p in tmp_path.iterdir()] == ["url-shortener.read-heavy.md"]
    for bad in (("../../etc/x", "v"), ("url-shortener", "../x")):  # the writes above land outside tmp_path, so only this guard proves they're refused
        with pytest.raises(ValueError):
            solutions.path(*bad)


def test_old_per_lesson_notes_move_to_the_first_variant_opened(tmp_path, monkeypatch):
    from app import solutions
    monkeypatch.setattr(solutions, "DIR", tmp_path)
    (tmp_path / "mcp-lambda.md").write_text("# MCP\n<!-- note: twist -->\n## Twist\nback off\n")
    assert solutions.load("mcp-lambda", "runaway-agent") == {"twist": "back off"}
    assert [p.name for p in tmp_path.iterdir()] == ["mcp-lambda.runaway-agent.md"]
    assert solutions.load("mcp-lambda", "slow-endpoint") is None


def test_designs_round_trip_on_disk(client, tmp_path, monkeypatch):
    from app import designs
    monkeypatch.setattr(designs, "DIR", tmp_path)
    data = {"version": 1, "nodes": [{"id": "svc", "type": "service", "position": {"x": 0, "y": 0}, "params": {}}], "edges": [],
            "sketch": {"elements": [{"id": "r", "type": "rectangle"}], "files": {}}}
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "load_design", "name": "sandbox"})
        assert ws.receive_json() == {"op": "design", "args": {"name": "sandbox", "data": None, "mtime": None}}
        ws.send_json({"type": "save_design", "name": "chat.channels", "data": data})
        ws.send_json({"type": "load_design", "name": "chat.channels"})
        reply = ws.receive_json()["args"]
        assert reply["data"] == data and reply["mtime"] > 1_700_000_000_000  # ms since the epoch
        ws.send_json({"type": "save_design", "name": "../../x", "data": data})  # ignored
    assert [p.name for p in tmp_path.iterdir()] == ["chat.channels.json"]
    for bad in ("../x", "a/b", "a..b", "", "A"):
        with pytest.raises(ValueError):
            designs.path(bad)
