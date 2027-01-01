-- All times are stored as UTC milliseconds since 1970.
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    BIGINT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id    INT NOT NULL,
  expires_at BIGINT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  user_id        INT NOT NULL,
  reference      VARCHAR(64) NOT NULL UNIQUE,
  amount         INT NOT NULL,
  currency       CHAR(3) NOT NULL,
  status         VARCHAR(20) NOT NULL,
  paid_amount    INT NULL,
  paid_currency  VARCHAR(3) NULL,
  channel        VARCHAR(30) NULL,
  paystack_id    VARCHAR(30) NULL,
  note           VARCHAR(255) NULL,
  created_at     BIGINT NOT NULL,
  updated_at     BIGINT NOT NULL,
  INDEX (user_id, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS subscriptions (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  payment_id INT NOT NULL UNIQUE,  -- one payment can never grant access twice
  starts_at  BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  INDEX (user_id, expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (payment_id) REFERENCES payments(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  message    VARCHAR(500) NOT NULL,
  created_at BIGINT NOT NULL,
  INDEX (user_id, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
