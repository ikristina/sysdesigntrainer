// The design canvas. React Flow does pan/zoom, dragging, selecting and connecting;
// we feed it nodes/edges from the store and handle drops from the palette.
// readOnly (explainers): no dragging, connecting, selecting, deleting or dropping.
import {
  Background, BackgroundVariant, ConnectionMode, Controls, ReactFlow, useReactFlow, type NodeChangeset, type XYPosition,
} from '@xyflow/react'
import { useCallback, useEffect, useState, type DragEvent } from 'react'
import { isContainer, type FlowNode } from '../design'
import { useDesign } from '../store'
import { BLOCK_H, BLOCK_W } from './BlockNode'
import { HighlightNote } from './HighlightNote'
import { edgeTypes, nodeTypes } from './nodeTypes'


export const DRAG_MIME = 'application/x-sysdesign-block'

export function Canvas({ readOnly = false }: { readOnly?: boolean }) {
  const nodes = useDesign((s) => s.nodes)
  const edges = useDesign((s) => s.edges)
  const onNodesChange = useDesign((s) => s.onNodesChange)
  const onEdgesChange = useDesign((s) => s.onEdgesChange)
  const onConnect = useDesign((s) => s.onConnect)
  const onReconnect = useDesign((s) => s.onReconnect)
  const addBlock = useDesign((s) => s.addBlock)
  const copy = useDesign((s) => s.copy)
  const paste = useDesign((s) => s.paste)
  const duplicate = useDesign((s) => s.duplicate)

  // Cmd/Ctrl+C / V copy and paste blocks, Cmd/Ctrl+D duplicates them, except while typing in a field.
  useEffect(() => {
    if (readOnly) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (!(e.metaKey || e.ctrlKey) || t.closest('input, textarea, select, [contenteditable="true"]')) return
      if (e.key === 'c' && !window.getSelection()?.toString()) copy()
      else if (e.key === 'v') { e.preventDefault(); paste() }
      else if (e.key === 'd') { e.preventDefault(); duplicate() } // not the browser's bookmark shortcut
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [readOnly, copy, paste, duplicate])
  // Zoom to fit only if the page opened with an autosaved design, not when you drop the first block.
  const [fitOnOpen] = useState(() => nodes.length > 0)
  const { screenToFlowPosition, getIntersectingNodes, getInternalNode, changeParent } = useReactFlow<FlowNode>()

  // Smallest region/AZ under a point (so a node dropped in an AZ goes into the AZ, not the region).
  // `skipId` excludes a node and everything inside it, so a region can't be put inside its own AZ.
  const containerAt = useCallback((p: XYPosition, skipId?: string) => {
    const insideSkipped = (n: FlowNode) => {
      for (let cur: FlowNode | undefined = n; cur; cur = cur.parentId ? getInternalNode(cur.parentId)?.internals.userNode : undefined) {
        if (cur.id === skipId) return true
      }
      return false
    }
    const area = (n: FlowNode) => (n.width ?? 0) * (n.height ?? 0)
    return getIntersectingNodes({ x: p.x, y: p.y, width: 1, height: 1 })
      .filter((n) => n.type === 'container' && !insideSkipped(n))
      .sort((a, b) => area(a) - area(b))[0]
  }, [getIntersectingNodes, getInternalNode])

  const onDragOver = useCallback((e: DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }, [])

  const onDrop = useCallback((e: DragEvent) => {
    e.preventDefault()
    const type = e.dataTransfer.getData(DRAG_MIME)
    if (!type) return
    const p = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    // Center normal blocks on the cursor; containers start at the cursor.
    const pos = isContainer(type) ? p : { x: p.x - BLOCK_W / 2, y: p.y - BLOCK_H / 2 }
    const parent = containerAt(p)
    if (!parent) return addBlock(type, pos)
    // Child positions are relative to the parent's top-left corner.
    const abs = getInternalNode(parent.id)!.internals.positionAbsolute
    addBlock(type, { x: pos.x - abs.x, y: pos.y - abs.y }, parent.id)
  }, [screenToFlowPosition, containerAt, getInternalNode, addBlock])

  // Center of a node in flow coordinates.
  const centerOf = useCallback((id: string) => {
    const internal = getInternalNode(id)
    if (!internal) return undefined
    const { x, y } = internal.internals.positionAbsolute
    return { x: x + (internal.measured.width ?? 0) / 2, y: y + (internal.measured.height ?? 0) / 2 }
  }, [getInternalNode])

  // Move a node into (or out of) whichever container its center is over.
  const reparent = useCallback((id: string) => {
    const center = centerOf(id)
    if (!center) return
    const target = containerAt(center, id)
    if ((target?.id ?? undefined) !== getInternalNode(id)?.internals.userNode.parentId) changeParent(id, target?.id ?? null)
  }, [centerOf, containerAt, getInternalNode, changeParent])

  // After a region/AZ is moved or resized, re-run the rule for every node now over it
  // (so it adopts them) and for its own children (so a shrunk box releases them).
  // Runs in an effect, after React Flow has taken in the new size and position.
  // A fresh object each time, so the same box settling twice still re-runs the effect.
  const [settled, setSettled] = useState<{ id: string }>()
  useEffect(() => {
    if (!settled) return
    const box = getInternalNode(settled.id)
    if (!box) return
    const { x, y } = box.internals.positionAbsolute
    const w = box.measured.width ?? 0, h = box.measured.height ?? 0
    for (const n of useDesign.getState().nodes) {
      if (n.id === settled.id) continue
      const c = centerOf(n.id)
      const over = c && c.x >= x && c.x <= x + w && c.y >= y && c.y <= y + h
      if (over || n.parentId === settled.id) reparent(n.id)
    }
  }, [settled, getInternalNode, centerOf, reparent])

  const onNodeDragStop = useCallback((_: unknown, node: FlowNode) => {
    reparent(node.id)
    if (node.type === 'container') setSettled({ id: node.id })
  }, [reparent])

  // A resize ends with a 'dimensions' change marked resizing: false.
  const onNodesChangeAndResize = useCallback((changes: NodeChangeset<FlowNode>) => {
    onNodesChange(changes)
    const ended = changes.getByType('dimensions').find((c) => c.resizing === false)
    if (ended && getInternalNode(ended.id)?.internals.userNode.type === 'container') setSettled({ id: ended.id })
  }, [onNodesChange, getInternalNode])

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChangeAndResize}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      connectionMode={ConnectionMode.Loose} // every handle is a "source" (BlockNode); Loose lets them end edges too
      onReconnect={readOnly ? undefined : onReconnect}
      onDrop={readOnly ? undefined : onDrop}
      onDragOver={readOnly ? undefined : onDragOver}
      onNodeDragStop={onNodeDragStop}
      nodesDraggable={!readOnly}
      nodesConnectable={!readOnly}
      elementsSelectable={!readOnly}
      deleteKeyCode={readOnly ? null : 'Backspace'}
      fitView={fitOnOpen}
    >
      <Background variant={BackgroundVariant.Dots} gap={22} color="var(--line-faint)" bgColor="var(--paper)" />
      <Controls />
      <HighlightNote />
    </ReactFlow>
  )
}
