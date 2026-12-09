-- Story 1.8 (partial), PP-11 (requests), PP-15 (notifications): tenant-scoped operational tables.

CREATE TABLE employees (
  id                       uuid PRIMARY KEY DEFAULT pp_uuid_v7(),
  tenant_id                uuid NOT NULL REFERENCES tenants (id),
  employee_code            text NOT NULL,
  name                     text NOT NULL,
  designation_name         text NOT NULL,
  department_id            uuid NOT NULL,
  date_of_birth            date NOT NULL,
  date_of_joining          date NOT NULL,
  expected_retirement_date date NOT NULL,
  pay_commission           text NOT NULL DEFAULT '7PC',
  last_pay                 numeric(14,2),
  scheme                   text NOT NULL DEFAULT 'OPS' CHECK (scheme IN ('OPS', 'NPS', 'RNPS')),
  status                   text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CASE_INITIATED', 'RETIRED')),
  case_id                  uuid,
  source                   text NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'IMPORT', 'DEMO')),
  created_at               timestamptz NOT NULL DEFAULT now(),
  created_by               uuid,
  updated_at               timestamptz NOT NULL DEFAULT now(),
  updated_by               uuid,
  version                  int NOT NULL DEFAULT 1,
  UNIQUE (tenant_id, employee_code),
  UNIQUE (id, tenant_id),
  FOREIGN KEY (department_id, tenant_id) REFERENCES departments (id, tenant_id),
  FOREIGN KEY (case_id, tenant_id) REFERENCES cases (id, tenant_id)
);
CREATE INDEX employees_retire_idx ON employees (tenant_id, expected_retirement_date) WHERE status = 'ACTIVE';
CREATE TRIGGER employees_touch BEFORE UPDATE ON employees
  FOR EACH ROW EXECUTE FUNCTION pp_touch_updated();
SELECT pp_enable_tenant_rls('employees'::regclass);

CREATE TABLE grievances (
  id              uuid PRIMARY KEY DEFAULT pp_uuid_v7(),
  tenant_id       uuid NOT NULL REFERENCES tenants (id),
  request_no      text NOT NULL,
  pensioner_id    uuid,
  pensioner_no    text,
  pensioner_name  text NOT NULL,
  category        text NOT NULL CHECK (category IN (
                    'BANK_CHANGE', 'NAME_OR_DETAILS', 'WRONG_AMOUNT', 'ARREARS',
                    'FAMILY_PENSION', 'PENSION_NOT_CREDITED', 'LIFE_CERTIFICATE'
                  )),
  channel         text NOT NULL DEFAULT 'COUNTER' CHECK (channel IN ('APP', 'WHATSAPP', 'HELPDESK', 'COUNTER')),
  status          text NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'IN_PROGRESS', 'OVERDUE', 'RESOLVED')),
  target_date     date NOT NULL,
  received_at     timestamptz NOT NULL DEFAULT now(),
  resolved_at     timestamptz,
  tone_flag       text,
  notes           text NOT NULL,
  resolution_note text,
  source          text NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'DEMO')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  created_by      uuid,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  updated_by      uuid,
  version         int NOT NULL DEFAULT 1,
  UNIQUE (tenant_id, request_no),
  UNIQUE (id, tenant_id),
  FOREIGN KEY (pensioner_id, tenant_id) REFERENCES pensioners (id, tenant_id)
);
CREATE INDEX grievances_status_idx ON grievances (tenant_id, status, target_date);
CREATE TRIGGER grievances_touch BEFORE UPDATE ON grievances
  FOR EACH ROW EXECUTE FUNCTION pp_touch_updated();
SELECT pp_enable_tenant_rls('grievances'::regclass);

CREATE TABLE notification_logs (
  id               uuid PRIMARY KEY DEFAULT pp_uuid_v7(),
  tenant_id        uuid NOT NULL REFERENCES tenants (id),
  channel          text NOT NULL CHECK (channel IN ('WHATSAPP', 'SMS', 'EMAIL')),
  recipient_name   text NOT NULL,
  recipient_masked text NOT NULL,
  template_key     text NOT NULL,
  category         text NOT NULL CHECK (category IN ('CASE_STAGE', 'LIFE_CERTIFICATE', 'GRIEVANCE', 'BILL_CREDIT')),
  message_preview  text NOT NULL,
  status           text NOT NULL DEFAULT 'SENT' CHECK (status IN ('QUEUED', 'SENT', 'DELIVERED', 'FAILED')),
  sent_at          timestamptz NOT NULL DEFAULT now(),
  source           text NOT NULL DEFAULT 'DEMO' CHECK (source IN ('SYSTEM', 'DEMO')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  updated_by       uuid,
  version          int NOT NULL DEFAULT 1
);
CREATE INDEX notification_logs_sent_idx ON notification_logs (tenant_id, sent_at DESC);
SELECT pp_enable_tenant_rls('notification_logs'::regclass);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    GRANT SELECT, INSERT, UPDATE ON employees, grievances TO app_user;
    GRANT SELECT, INSERT ON notification_logs TO app_user;
    REVOKE DELETE, TRUNCATE ON employees, grievances, notification_logs FROM app_user;
  END IF;
END $$;

-- Backfill operational view/resolve/audit permissions on existing built-in roles.
INSERT INTO role_permissions (tenant_id, role_id, permission_code)
SELECT r.tenant_id, r.id, p.code
  FROM roles r
  CROSS JOIN (VALUES
    ('CLERK', 'lc.record'),
    ('CLERK', 'request.view'),
    ('CLERK', 'request.resolve'),
    ('TENANT_ADMIN', 'request.view'),
    ('TENANT_ADMIN', 'request.resolve'),
    ('TENANT_ADMIN', 'audit.view'),
    ('AUDITOR_READONLY', 'request.view')
  ) AS p(role_code, code)
 WHERE r.is_builtin = true AND r.code = p.role_code
ON CONFLICT (role_id, permission_code) DO NOTHING;
