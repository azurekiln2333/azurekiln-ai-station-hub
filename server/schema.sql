CREATE DATABASE IF NOT EXISTS `azurekiln_ai_hub`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `azurekiln_ai_hub`;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(180) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY users_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS boards (
  slug VARCHAR(60) NOT NULL,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  icon VARCHAR(80) NOT NULL DEFAULT 'LayoutGrid',
  kind ENUM('relay', 'directory') NOT NULL DEFAULT 'directory',
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stations (
  id VARCHAR(80) NOT NULL,
  name VARCHAR(160) NOT NULL,
  tagline VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  url VARCHAR(500) NOT NULL,
  api_endpoint VARCHAR(500) NOT NULL,
  cdk_url VARCHAR(500) NULL,
  board_slug VARCHAR(60) NOT NULL DEFAULT 'relay',
  category VARCHAR(80) NOT NULL,
  tags JSON NOT NULL,
  models JSON NOT NULL,
  model_links JSON NOT NULL,
  region VARCHAR(80) NOT NULL,
  latency INT UNSIGNED NOT NULL DEFAULT 0,
  uptime VARCHAR(40) NOT NULL,
  status ENUM('online', 'degraded', 'offline') NOT NULL DEFAULT 'online',
  last_checked_at DATETIME NULL,
  status_error VARCHAR(255) NULL,
  security JSON NOT NULL,
  pricing VARCHAR(160) NOT NULL,
  launch_label VARCHAR(80) NOT NULL,
  icon VARCHAR(80) NOT NULL,
  icon_url VARCHAR(500) NULL,
  accent VARCHAR(40) NOT NULL,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  click_count INT UNSIGNED NOT NULL DEFAULT 0,
  supports_checkin BOOLEAN NOT NULL DEFAULT FALSE,
  checkin_quota VARCHAR(120) NOT NULL DEFAULT '',
  score INT UNSIGNED NOT NULL DEFAULT 0,
  api_shape VARCHAR(120) NOT NULL,
  use_cases JSON NOT NULL,
  docs VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY stations_category_idx (category),
  KEY stations_board_slug_idx (board_slug),
  KEY stations_sort_order_idx (sort_order),
  KEY stations_score_idx (score),
  CONSTRAINT stations_board_fk FOREIGN KEY (board_slug) REFERENCES boards (slug) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS favorites (
  user_id INT UNSIGNED NOT NULL,
  station_id VARCHAR(80) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, station_id),
  CONSTRAINT favorites_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT favorites_station_fk FOREIGN KEY (station_id) REFERENCES stations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS comments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  station_id VARCHAR(80) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  content VARCHAR(1000) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY comments_station_idx (station_id),
  CONSTRAINT comments_station_fk FOREIGN KEY (station_id) REFERENCES stations (id) ON DELETE CASCADE,
  CONSTRAINT comments_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS votes (
  user_id INT UNSIGNED NOT NULL,
  station_id VARCHAR(80) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, station_id),
  CONSTRAINT votes_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT votes_station_fk FOREIGN KEY (station_id) REFERENCES stations (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submissions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(160) NOT NULL,
  url VARCHAR(500) NOT NULL,
  tagline VARCHAR(255) NOT NULL DEFAULT '',
  category VARCHAR(80) NOT NULL DEFAULT '未分类',
  board_slug VARCHAR(60) NOT NULL DEFAULT 'official',
  contact VARCHAR(160) NOT NULL DEFAULT '',
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY submissions_status_idx (status),
  CONSTRAINT submissions_board_fk FOREIGN KEY (board_slug) REFERENCES boards (slug) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
