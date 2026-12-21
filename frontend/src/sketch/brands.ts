// The brand pack: tools that come up in system design but aren't simulator presets. Logos from Simple Icons
// (CC0 for the package; the logos stay their owners' trademarks). `as` = the block it's drawn as and tagged
// with (customData.blockType), so Claude and a later "send to sketch" know what it stands for. No `as` = a
// plain box: ops and dev tools that aren't a box in the request path.
// Simple Icons has no AWS or Azure logos (removed at the owners' request): import a community library for those.

// One raw SVG file per logo (not the simple-icons index), so the logos load with the sketch, not the sim view.
const svgs = import.meta.glob<string>('/node_modules/simple-icons/icons/{akamai,anthropic,apacheairflow,apacheflink,apachepulsar,apachespark,auth0,ceph,clickhouse,cloudflareworkers,consul,couchbase,datadog,docker,elasticsearch,envoyproxy,etcd,fastly,firebase,googlebigquery,googlebigtable,googlecloud,googlecloudspanner,googlecloudstorage,googlepubsub,grafana,graphql,haproxy,huggingface,influxdb,istio,jaeger,kong,kubernetes,mariadb,milvus,minio,natsdotio,neo4j,nginx,okta,ollama,opentelemetry,prometheus,qdrant,scylladb,sentry,snowflake,socketdotio,sqlite,stripe,supabase,temporal,terraform,timescale,traefikproxy,vault,vercel}.svg', { query: '?raw', import: 'default', eager: true })
const pathOf = (slug: string) => svgs[`/node_modules/simple-icons/icons/${slug}.svg`]?.match(/ d="([^"]+)"/)?.[1] ?? ''

/** slug: the Simple Icons file name. */
export type Brand = { id: string; label: string; slug: string; path: string; as?: string }
const b = (id: string, label: string, slug: string, as?: string): Brand => ({ id, label, slug, path: pathOf(slug), as })

export const brands: Brand[] = [
  // edge and traffic
  b('akamai', 'Akamai', 'akamai', 'cdn'), b('fastly', 'Fastly', 'fastly', 'cdn'),
  b('nginx', 'NGINX', 'nginx', 'load_balancer'), b('haproxy', 'HAProxy', 'haproxy', 'load_balancer'),
  b('envoy', 'Envoy', 'envoyproxy', 'load_balancer'), b('traefik', 'Traefik', 'traefikproxy', 'load_balancer'),
  b('kong', 'Kong', 'kong', 'api_gateway'), b('graphql', 'GraphQL', 'graphql', 'api_gateway'),
  b('socketio', 'Socket.IO', 'socketdotio', 'ws_gateway'),
  // compute
  b('kubernetes', 'Kubernetes', 'kubernetes', 'service'), b('docker', 'Docker', 'docker', 'service'),
  b('cf_workers', 'CF Workers', 'cloudflareworkers', 'function'), b('vercel', 'Vercel', 'vercel', 'function'),
  b('gcp', 'Google Cloud', 'googlecloud', 'service'), b('temporal', 'Temporal', 'temporal', 'worker'),
  b('spark', 'Spark', 'apachespark', 'stream_processor'), b('flink', 'Flink', 'apacheflink', 'stream_processor'),
  b('airflow', 'Airflow', 'apacheairflow', 'worker'),
  // data
  b('mariadb', 'MariaDB', 'mariadb', 'sql_db'), b('sqlite', 'SQLite', 'sqlite', 'sql_db'),
  b('spanner', 'Spanner', 'googlecloudspanner', 'sql_db'), b('supabase', 'Supabase', 'supabase', 'sql_db'),
  b('timescale', 'Timescale', 'timescale', 'tsdb'), b('influxdb', 'InfluxDB', 'influxdb', 'tsdb'),
  b('scylladb', 'ScyllaDB', 'scylladb', 'wide_column'), b('bigtable', 'Bigtable', 'googlebigtable', 'wide_column'),
  b('couchbase', 'Couchbase', 'couchbase', 'kv'), b('firebase', 'Firebase', 'firebase', 'kv'), b('etcd', 'etcd', 'etcd', 'kv'),
  b('neo4j', 'Neo4j', 'neo4j', 'graph_db'), b('elasticsearch', 'Elasticsearch', 'elasticsearch', 'search'),
  b('clickhouse', 'ClickHouse', 'clickhouse', 'sql_db'), b('bigquery', 'BigQuery', 'googlebigquery', 'sql_db'),
  b('snowflake', 'Snowflake', 'snowflake', 'sql_db'),
  b('qdrant', 'Qdrant', 'qdrant', 'vector_db'), b('milvus', 'Milvus', 'milvus', 'vector_db'),
  b('minio', 'MinIO', 'minio', 'blob'), b('gcs', 'Cloud Storage', 'googlecloudstorage', 'blob'), b('ceph', 'Ceph', 'ceph', 'blob'),
  // async
  b('pulsar', 'Pulsar', 'apachepulsar', 'stream'), b('nats', 'NATS', 'natsdotio', 'pubsub'), b('gcp_pubsub', 'Pub/Sub', 'googlepubsub', 'pubsub'),
  // AI
  b('anthropic', 'Anthropic', 'anthropic', 'llm'), b('ollama', 'Ollama', 'ollama', 'llm'), b('huggingface', 'Hugging Face', 'huggingface', 'embedding'),
  // around the system: identity, payments, ops
  b('auth0', 'Auth0', 'auth0', 'service'), b('okta', 'Okta', 'okta', 'service'), b('stripe', 'Stripe', 'stripe', 'service'),
  b('consul', 'Consul', 'consul'), b('vault', 'Vault', 'vault'), b('istio', 'Istio', 'istio'), b('terraform', 'Terraform', 'terraform'),
  b('prometheus', 'Prometheus', 'prometheus'), b('grafana', 'Grafana', 'grafana'), b('datadog', 'Datadog', 'datadog'),
  b('opentelemetry', 'OpenTelemetry', 'opentelemetry'), b('jaeger', 'Jaeger', 'jaeger'), b('sentry', 'Sentry', 'sentry'),
]
