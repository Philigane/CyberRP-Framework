import type { Migration } from '@cyberrp/sdk/types';

const T = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';

/** Core tables (resource "cyberrp"). One statement per `;` line end. */
export const coreMigrations: Migration[] = [
  {
    version: 1,
    name: 'init',
    sql: `
CREATE TABLE IF NOT EXISTS accounts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  locale VARCHAR(8) NOT NULL DEFAULT 'fr',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NULL
) ${T};
CREATE TABLE IF NOT EXISTS account_identities (
  provider VARCHAR(32) NOT NULL,
  external_id VARCHAR(191) NOT NULL,
  account_id INT UNSIGNED NOT NULL,
  UNIQUE KEY uq_identity (provider, external_id),
  KEY idx_identity_account (account_id),
  CONSTRAINT fk_identity_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS local_credentials (
  account_id INT UNSIGNED NOT NULL PRIMARY KEY,
  username VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  UNIQUE KEY uq_local_username (username),
  CONSTRAINT fk_credentials_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  account_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  KEY idx_tokens_account (account_id),
  KEY idx_tokens_expires (expires_at),
  CONSTRAINT fk_tokens_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS characters (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_id INT UNSIGNED NOT NULL,
  firstname VARCHAR(64) NOT NULL,
  lastname VARCHAR(64) NOT NULL,
  birthdate DATE NOT NULL,
  sex ENUM('male','female') NOT NULL,
  description TEXT NOT NULL,
  pos_x DOUBLE NOT NULL DEFAULT 0,
  pos_y DOUBLE NOT NULL DEFAULT 0,
  pos_z DOUBLE NOT NULL DEFAULT 0,
  yaw DOUBLE NOT NULL DEFAULT 0,
  metadata JSON NOT NULL DEFAULT '{}',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_played_at DATETIME NULL,
  deleted_at DATETIME NULL,
  KEY idx_characters_account (account_id),
  KEY idx_characters_deleted (deleted_at),
  CONSTRAINT fk_characters_account FOREIGN KEY (account_id) REFERENCES accounts (id)
) ${T};
CREATE TABLE IF NOT EXISTS character_drafts (
  account_id INT UNSIGNED NOT NULL PRIMARY KEY,
  current_step VARCHAR(64) NOT NULL,
  data JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_drafts_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS restart_sessions (
  mp_player_id INT UNSIGNED NOT NULL PRIMARY KEY,
  ip VARCHAR(64) NOT NULL,
  nickname VARCHAR(191) NOT NULL,
  account_id INT UNSIGNED NOT NULL,
  character_id INT UNSIGNED NULL,
  state VARCHAR(32) NOT NULL,
  expires_at DATETIME NOT NULL
) ${T};
`,
  },
  {
    version: 2,
    name: 'account_admin_groups',
    sql: `
CREATE TABLE IF NOT EXISTS account_admin_groups (
  account_id INT UNSIGNED NOT NULL PRIMARY KEY,
  CONSTRAINT fk_admin_group_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
) ${T};
`,
  },
  {
    version: 3,
    name: 'account_bans',
    sql: `
CREATE TABLE IF NOT EXISTS account_bans (
  account_id INT UNSIGNED NOT NULL PRIMARY KEY,
  reason VARCHAR(160) NOT NULL,
  banned_by INT UNSIGNED NULL,
  banned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_banned_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
) ${T};
`,
  },
  {
    version: 4,
    name: 'account_admin_role',
    sql: `ALTER TABLE account_admin_groups
      ADD COLUMN IF NOT EXISTS role ENUM('admin', 'superadmin') NOT NULL DEFAULT 'admin';`,
  },
  {
    version: 5,
    name: 'server_settings',
    sql: `
CREATE TABLE IF NOT EXISTS server_settings (
  name VARCHAR(64) NOT NULL PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ${T};
`,
  },
  {
    version: 6,
    name: 'inventory',
    sql: `
CREATE TABLE IF NOT EXISTS character_items (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  character_id INT UNSIGNED NOT NULL,
  container VARCHAR(32) NOT NULL DEFAULT 'main',
  item VARCHAR(128) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  quality VARCHAR(32) NULL,
  parts JSON NULL,
  worn TINYINT(1) NOT NULL DEFAULT 0,
  equip_slot VARCHAR(64) NULL,
  metadata JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_character_items_container (character_id, container),
  CONSTRAINT fk_character_items_character FOREIGN KEY (character_id) REFERENCES characters (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS inventory_ground (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  z DOUBLE NOT NULL,
  items JSON NOT NULL,
  expires_at DATETIME NOT NULL,
  KEY idx_inventory_ground_expires (expires_at)
) ${T};
CREATE TABLE IF NOT EXISTS character_quickslots (
  character_id INT UNSIGNED NOT NULL PRIMARY KEY,
  slots JSON NOT NULL,
  active TINYINT NOT NULL DEFAULT 0,
  CONSTRAINT fk_character_quickslots_character FOREIGN KEY (character_id) REFERENCES characters (id) ON DELETE CASCADE
) ${T};
`,
  },
  {
    version: 7,
    name: 'inventory_ground_dimension',
    sql: 'ALTER TABLE inventory_ground ADD COLUMN dimension INT NOT NULL DEFAULT 0;',
  },
  {
    version: 8,
    name: 'bank',
    sql: `
CREATE TABLE IF NOT EXISTS bank_accounts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  number VARCHAR(16) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  label VARCHAR(64) NULL,
  balance BIGINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  UNIQUE KEY uq_bank_accounts_number (number)
) ${T};
CREATE TABLE IF NOT EXISTS bank_account_holders (
  account_id INT UNSIGNED NOT NULL,
  character_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (account_id, character_id),
  KEY idx_bank_account_holders_character (character_id),
  CONSTRAINT fk_bank_account_holders_account FOREIGN KEY (account_id) REFERENCES bank_accounts (id) ON DELETE CASCADE,
  CONSTRAINT fk_bank_account_holders_character FOREIGN KEY (character_id) REFERENCES characters (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS bank_transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_id INT UNSIGNED NOT NULL,
  at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  kind VARCHAR(16) NOT NULL,
  amount BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  counterpart_number VARCHAR(16) NULL,
  actor_character_id INT UNSIGNED NULL,
  actor_account_id INT UNSIGNED NULL,
  machine_id VARCHAR(32) NULL,
  source VARCHAR(64) NOT NULL DEFAULT 'cyberrp',
  reason VARCHAR(120) NULL,
  KEY idx_bank_transactions_account (account_id, id),
  CONSTRAINT fk_bank_transactions_account FOREIGN KEY (account_id) REFERENCES bank_accounts (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS bank_machines (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  source VARCHAR(16) NOT NULL,
  drop_point_key VARCHAR(64) NULL,
  role VARCHAR(16) NOT NULL DEFAULT 'atm',
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  model VARCHAR(255) NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  z DOUBLE NOT NULL,
  yaw DOUBLE NOT NULL DEFAULT 0,
  dimension INT NOT NULL DEFAULT 0,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bank_machines_drop_point (drop_point_key)
) ${T};
`,
  },
  {
    version: 9,
    name: 'jobs',
    sql: `
CREATE TABLE IF NOT EXISTS organizations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(16) NOT NULL,
  name VARCHAR(64) NOT NULL,
  authority TINYINT(1) NOT NULL DEFAULT 0,
  account_number VARCHAR(16) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  UNIQUE KEY uq_organizations_name (name)
) ${T};
CREATE TABLE IF NOT EXISTS organization_grades (
  organization_id INT UNSIGNED NOT NULL,
  \`rank\` INT UNSIGNED NOT NULL,
  name VARCHAR(64) NOT NULL,
  salary INT UNSIGNED NOT NULL DEFAULT 0,
  rights VARCHAR(128) NOT NULL DEFAULT '',
  PRIMARY KEY (organization_id, \`rank\`),
  CONSTRAINT fk_org_grades_org FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS organization_members (
  organization_id INT UNSIGNED NOT NULL,
  character_id INT UNSIGNED NOT NULL,
  \`rank\` INT UNSIGNED NOT NULL,
  job_order INT UNSIGNED NOT NULL DEFAULT 0,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id, character_id),
  KEY idx_org_members_character (character_id),
  CONSTRAINT fk_org_members_org FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE,
  CONSTRAINT fk_org_members_character FOREIGN KEY (character_id) REFERENCES characters (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS organization_announcements (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id INT UNSIGNED NOT NULL,
  author_character_id INT UNSIGNED NOT NULL,
  text VARCHAR(280) NOT NULL,
  at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_org_announcements_org (organization_id, id),
  CONSTRAINT fk_org_announcements_org FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS bills (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  organization_id INT UNSIGNED NOT NULL,
  issuer_character_id INT UNSIGNED NULL,
  debtor_character_id INT UNSIGNED NOT NULL,
  kind VARCHAR(16) NOT NULL,
  amount INT UNSIGNED NOT NULL,
  reason VARCHAR(120) NOT NULL,
  state VARCHAR(16) NOT NULL DEFAULT 'due',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  settled_at DATETIME NULL,
  paid_from_number VARCHAR(16) NULL,
  KEY idx_bills_org_state (organization_id, state),
  KEY idx_bills_debtor_state (debtor_character_id, state),
  CONSTRAINT fk_bills_org FOREIGN KEY (organization_id) REFERENCES organizations (id),
  CONSTRAINT fk_bills_issuer FOREIGN KEY (issuer_character_id) REFERENCES characters (id) ON DELETE SET NULL
) ${T};
ALTER TABLE bank_machines ADD COLUMN IF NOT EXISTS organization_id INT UNSIGNED NULL;
INSERT INTO organizations (name, kind, authority)
SELECT 'NCPD', 'company', 1
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE name = 'NCPD');
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 0, 'Recrue', 400, '' FROM organizations
WHERE name = 'NCPD' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 0
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 1, 'Agent', 600, 'invoice,fine' FROM organizations
WHERE name = 'NCPD' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 1
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 2, 'Sergent', 800, 'recruit,invoice,fine' FROM organizations
WHERE name = 'NCPD' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 2
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 3, 'Lieutenant', 1000, 'recruit,promote,fire,invoice,fine' FROM organizations
WHERE name = 'NCPD' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 3
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 4, 'Capitaine', 1300, 'recruit,promote,fire,announce,invoice,fine,account,salaries' FROM organizations
WHERE name = 'NCPD' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 4
);
INSERT INTO organizations (name, kind, authority)
SELECT 'Trauma Team', 'company', 0
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE name = 'Trauma Team');
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 0, 'Ambulancier', 500, 'invoice' FROM organizations
WHERE name = 'Trauma Team' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 0
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 1, 'Médecin', 800, 'recruit,invoice' FROM organizations
WHERE name = 'Trauma Team' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 1
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 2, 'Chef d''équipe', 1100, 'recruit,promote,fire,announce,invoice,fine,account,salaries' FROM organizations
WHERE name = 'Trauma Team' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 2
);
INSERT INTO organizations (name, kind, authority)
SELECT 'Taxi Delamain', 'free', 0
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE name = 'Taxi Delamain');
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 0, 'Chauffeur', 250, 'recruit,promote,fire,announce,invoice,fine,account,salaries' FROM organizations
WHERE name = 'Taxi Delamain' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 0
);
INSERT INTO organizations (name, kind, authority)
SELECT 'Tyger Claws', 'faction', 0
WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE name = 'Tyger Claws');
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 0, 'Recrue', 0, '' FROM organizations
WHERE name = 'Tyger Claws' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 0
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 1, 'Membre', 0, '' FROM organizations
WHERE name = 'Tyger Claws' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 1
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 2, 'Lieutenant', 0, 'recruit,invoice' FROM organizations
WHERE name = 'Tyger Claws' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 2
);
INSERT INTO organization_grades (organization_id, \`rank\`, name, salary, rights)
SELECT id, 3, 'Chef', 0, 'recruit,promote,fire,announce,invoice,fine,account,salaries' FROM organizations
WHERE name = 'Tyger Claws' AND NOT EXISTS (
  SELECT 1 FROM organization_grades WHERE organization_id = organizations.id AND \`rank\` = 3
);
`,
  },
  {
    version: 10,
    name: 'vehicles',
    sql: `
CREATE TABLE IF NOT EXISTS garages (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  owner_kind VARCHAR(16) NULL,
  owner_id INT UNSIGNED NULL,
  capacity INT UNSIGNED NOT NULL DEFAULT 0,
  machine_id INT UNSIGNED NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  z DOUBLE NOT NULL,
  yaw DOUBLE NOT NULL DEFAULT 0,
  dimension INT NOT NULL DEFAULT 0
) ${T};
CREATE TABLE IF NOT EXISTS vehicles (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  plate VARCHAR(10) NOT NULL,
  model VARCHAR(255) NOT NULL,
  appearance VARCHAR(255) NOT NULL,
  owner_kind VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  location VARCHAR(16) NOT NULL DEFAULT 'world',
  garage_id INT UNSIGNED NULL,
  x DOUBLE NOT NULL,
  y DOUBLE NOT NULL,
  z DOUBLE NOT NULL,
  yaw DOUBLE NOT NULL DEFAULT 0,
  dimension INT NOT NULL DEFAULT 0,
  locked TINYINT(1) NOT NULL DEFAULT 0,
  lock_version INT UNSIGNED NOT NULL DEFAULT 1,
  min_rank INT UNSIGNED NOT NULL DEFAULT 0,
  customization JSON NULL,
  last_driver_character_id INT UNSIGNED NULL,
  last_driver_chip VARCHAR(12) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vehicles_plate (plate),
  KEY idx_vehicles_owner (owner_kind, owner_id),
  KEY idx_vehicles_garage (garage_id)
) ${T};
CREATE TABLE IF NOT EXISTS vehicle_co_owners (
  vehicle_id INT UNSIGNED NOT NULL,
  character_id INT UNSIGNED NOT NULL,
  registered_name VARCHAR(64) NOT NULL,
  origin VARCHAR(16) NOT NULL,
  trace JSON NOT NULL DEFAULT '{}',
  added_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (vehicle_id, character_id),
  CONSTRAINT fk_vehicle_co_owners_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE CASCADE,
  CONSTRAINT fk_vehicle_co_owners_character FOREIGN KEY (character_id) REFERENCES characters (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS vehicle_chips (
  serial VARCHAR(12) NOT NULL PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  lock_version INT UNSIGNED NOT NULL,
  issued_to_character_id INT UNSIGNED NULL,
  origin VARCHAR(16) NOT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at DATETIME NULL,
  KEY idx_vehicle_chips_vehicle (vehicle_id),
  CONSTRAINT fk_vehicle_chips_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE CASCADE
) ${T};
CREATE TABLE IF NOT EXISTS vehicle_items (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT UNSIGNED NOT NULL,
  item VARCHAR(128) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  quality VARCHAR(32) NULL,
  parts JSON NULL,
  metadata JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_vehicle_items_vehicle (vehicle_id),
  CONSTRAINT fk_vehicle_items_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE CASCADE
) ${T};
ALTER TABLE bills MODIFY COLUMN debtor_character_id INT UNSIGNED NULL;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS debtor_org_id INT UNSIGNED NULL;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS plate VARCHAR(10) NULL;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS chip_serial VARCHAR(12) NULL;
ALTER TABLE bank_machines ADD COLUMN IF NOT EXISTS garage_id INT UNSIGNED NULL;
`,
  },
  {
    version: 11,
    name: 'doors',
    sql: `
CREATE TABLE IF NOT EXISTS doors (
  hash VARCHAR(20) NOT NULL PRIMARY KEY,
  label VARCHAR(64) NOT NULL,
  owner_kind VARCHAR(16) NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  min_rank INT UNSIGNED NOT NULL DEFAULT 0,
  state VARCHAR(8) NOT NULL,
  x DOUBLE NOT NULL, y DOUBLE NOT NULL, z DOUBLE NOT NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ${T};
`,
  },
  {
    version: 12,
    name: 'admin_places',
    sql: `
CREATE TABLE IF NOT EXISTS admin_places (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(48) NOT NULL,
  x DOUBLE NOT NULL, y DOUBLE NOT NULL, z DOUBLE NOT NULL,
  author VARCHAR(64) NOT NULL,
  created_by INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ${T};
`,
  },
];
