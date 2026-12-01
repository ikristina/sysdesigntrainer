import { siPostgresql } from 'simple-icons'
import { sql_db } from '../sql_db'
import { presetBlock } from './preset'

const rds = 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide'

// A bigger Postgres primary with a synchronous standby in another AZ that takes no reads (RDS Multi-AZ instance).
export const postgres_multi_az = presetBlock({
  id: 'postgres_multi_az', base: sql_db, label: 'Postgres Multi-AZ', logo: siPostgresql,
  params: { capacity_rps: 12000, pool_size: 100 },
  cost: 1.8,
  facts: [
    'A standby in another AZ copies every write synchronously, so a failover loses no acknowledged writes',
    'The standby serves no reads: reads go to the primary (or to read replicas you add)',
    'Failover typically takes 60-120 s',
    'Sync replication can add write and commit latency (not modeled)',
  ],
  sources: {
    standby: `${rds}/Concepts.MultiAZSingleStandby.html (synchronous standby; "To serve read-only traffic, use a Multi-AZ DB cluster or a read replica instead")`,
    failover: `${rds}/Concepts.MultiAZ.Failover.html ("Failover times are typically 60-120 seconds")`,
    pool_size: 'https://www.postgresql.org/docs/current/runtime-config-connection.html ("The default is typically 100 connections")',
  },
  estimates: ['cost', 'capacity_rps'],
  notes: 'cost is an estimate: db.r6g.2xlarge (8 vCPU) at about $0.90/hr Single-AZ (third-party price lists, ~$656/month), doubled for the standby. capacity_rps 12k is an estimate: 4x the 3k used for the 2 vCPU Postgres block.',
})
