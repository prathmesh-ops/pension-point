-- Story 2.10 (part): LC register per pensioner per cycle (PP-10-1).

CREATE TABLE life_certificates (
  id            uuid PRIMARY KEY DEFAULT pp_uuid_v7(),
  tenant_id     uuid NOT NULL REFERENCES tenants (id),
  pensioner_id  uuid NOT NULL,
  cycle_year    int NOT NULL CHECK (cycle_year BETWEEN 1990 AND 2100),
  status        text NOT NULL CHECK (status IN ('RECEIVED', 'PENDING', 'EXEMPT')),
  source        text CHECK (source IS NULL OR source IN ('PROVIDER', 'OFFICE', 'BANK', 'APP', 'MOCK')),
  received_on   date,
  provider_ref  text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    uuid,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    uuid,
  version       int NOT NULL DEFAULT 1,
  UNIQUE (tenant_id, pensioner_id, cycle_year),
  UNIQUE (id, tenant_id),
  FOREIGN KEY (pensioner_id, tenant_id) REFERENCES pensioners (id, tenant_id)
);
CREATE TRIGGER life_certificates_touch BEFORE UPDATE ON life_certificates
  FOR EACH ROW EXECUTE FUNCTION pp_touch_updated();

SELECT pp_enable_tenant_rls('life_certificates'::regclass);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    GRANT SELECT, INSERT, UPDATE ON life_certificates TO app_user;
    REVOKE DELETE, TRUNCATE ON life_certificates FROM app_user;
  END IF;
END $$;