-- Import once into an empty MySQL database. No existing tables are dropped.
-- Fresh installs intentionally omit SMTP, payment secrets and device keys.
-- Never reimport this file to repair an existing shop.
SET NAMES utf8mb4;


CREATE TABLE `attempts` (
  `ip` varchar(64) DEFAULT NULL,
  `stamp` timestamp NOT NULL DEFAULT current_timestamp(),
  KEY `ip` (`ip`,`stamp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `catalog_master` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `kind` varchar(12) NOT NULL,
  `label` varchar(60) NOT NULL,
  `preferred` tinyint(1) NOT NULL DEFAULT 0,
  `archived_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `kind` (`kind`,`label`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `customer_addresses` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `customer` int(11) NOT NULL,
  `details` text NOT NULL,
  PRIMARY KEY (`id`),
  KEY `customer` (`customer`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `customer_blocks` (
  `customer` int(11) NOT NULL,
  `phone` varchar(15) NOT NULL,
  PRIMARY KEY (`customer`,`phone`),
  KEY `phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `delivery_codes` (
  `order_id` int(11) NOT NULL,
  `code` char(6) NOT NULL,
  `failures` int(11) DEFAULT 0,
  `last_failure` datetime DEFAULT NULL,
  PRIMARY KEY (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `delivery_proofs` (
  `order_id` int(11) NOT NULL,
  `slot` tinyint(4) NOT NULL,
  `mime` varchar(24) NOT NULL,
  `image` mediumblob NOT NULL,
  `run_id` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`order_id`,`run_id`,`slot`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `delivery_runs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `order_id` int(11) NOT NULL,
  `rider` int(11) NOT NULL,
  `items` text NOT NULL,
  `total` int(11) NOT NULL,
  `fee` int(11) NOT NULL,
  `collection_method` varchar(24) DEFAULT NULL,
  `otp_verified` tinyint(1) DEFAULT NULL,
  `otp_policy` varchar(12) DEFAULT NULL,
  `proof_count` int(11) DEFAULT NULL,
  `picked_at` datetime DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `settled_at` datetime DEFAULT NULL,
  `due_epoch` bigint(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `order_id` (`order_id`),
  KEY `rider` (`rider`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `driver_location` (
  `rider` int(11) NOT NULL,
  `latitude` decimal(9,6) DEFAULT NULL,
  `longitude` decimal(9,6) DEFAULT NULL,
  `accuracy` int(11) DEFAULT NULL,
  `recorded` datetime NOT NULL,
  PRIMARY KEY (`rider`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `order_events` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `order_id` int(11) NOT NULL,
  `actor` int(11) DEFAULT NULL,
  `kind` varchar(60) DEFAULT NULL,
  `note` varchar(500) DEFAULT NULL,
  `stamp` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `order_id` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `orders` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `customer` int(11) DEFAULT NULL,
  `recipient` varchar(100) DEFAULT NULL,
  `phone` varchar(15) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `items` text DEFAULT NULL,
  `fee` int(11) DEFAULT NULL,
  `total` int(11) DEFAULT NULL,
  `method` varchar(20) DEFAULT NULL,
  `paid` tinyint(1) DEFAULT 0,
  `status` varchar(30) DEFAULT NULL,
  `rider` int(11) DEFAULT NULL,
  `gateway` varchar(100) DEFAULT NULL,
  `payment` varchar(100) DEFAULT NULL,
  `created` timestamp NOT NULL DEFAULT current_timestamp(),
  `picked_at` datetime DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `settled_at` datetime DEFAULT NULL,
  `destination` text DEFAULT NULL,
  `collection_method` varchar(24) DEFAULT NULL,
  `proof_count` tinyint(4) NOT NULL DEFAULT 0,
  `otp_policy` varchar(12) NOT NULL DEFAULT 'Off',
  `otp_verified` tinyint(1) NOT NULL DEFAULT 0,
  `work` text DEFAULT NULL,
  `split_ok` tinyint(1) NOT NULL DEFAULT 0,
  `run_no` int(11) NOT NULL DEFAULT 0,
  `upi_details` text DEFAULT NULL,
  `upi_ref` varchar(32) DEFAULT NULL,
  `demo` tinyint(1) NOT NULL DEFAULT 0,
  `held_status` varchar(30) DEFAULT NULL,
  `retry_at` datetime DEFAULT NULL,
  `case_version` int(11) NOT NULL DEFAULT 0,
  `refund_due` int(11) NOT NULL DEFAULT 0,
  `refund_state` varchar(20) DEFAULT NULL,
  `refund_ref` varchar(64) DEFAULT NULL,
  `timing` text DEFAULT NULL,
  `door_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `gateway` (`gateway`),
  UNIQUE KEY `payment` (`payment`),
  UNIQUE KEY `refund_reference` (`refund_ref`),
  KEY `customer` (`customer`),
  KEY `rider` (`rider`),
  KEY `phone` (`phone`),
  KEY `retry_due` (`status`,`retry_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `products` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(120) DEFAULT NULL,
  `category` varchar(60) DEFAULT NULL,
  `pack` varchar(60) DEFAULT NULL,
  `price` int(11) DEFAULT NULL,
  `stock` int(11) DEFAULT NULL,
  `details` text DEFAULT NULL,
  `image` varchar(150) DEFAULT NULL,
  `active` tinyint(1) DEFAULT 1,
  `parent` int(11) NOT NULL DEFAULT 0,
  `available` tinyint(1) NOT NULL DEFAULT 1,
  `rich` tinyint(1) NOT NULL DEFAULT 0,
  `archived_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `parent` (`parent`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `settings` (
  `id` int(11) NOT NULL,
  `data` text DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- An order_id of 0 represents a general notification such as a driver assignment or test.
CREATE TABLE `shop_alerts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL,
  `order_id` int(11) NOT NULL,
  `topic` varchar(32) NOT NULL,
  `title` varchar(120) NOT NULL,
  `body` varchar(600) NOT NULL,
  `created` datetime NOT NULL,
  `seen` tinyint(4) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `inbox` (`user_id`,`id`),
  KEY `unread` (`user_id`,`seen`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `shop_devices` (
  `device` char(64) NOT NULL,
  `user_id` int(11) NOT NULL,
  `endpoint` text NOT NULL,
  PRIMARY KEY (`device`),
  KEY `devices` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `shop_invoices` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` int(11) NOT NULL,
  `run_id` int(11) NOT NULL,
  `number` varchar(40) NOT NULL,
  `issued` datetime NOT NULL,
  `document` mediumtext NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `number` (`number`),
  UNIQUE KEY `invoice_delivery` (`order_id`,`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `shop_outbox` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `alert_id` bigint(20) unsigned NOT NULL,
  `channel` varchar(8) NOT NULL,
  `attempts` int(11) NOT NULL DEFAULT 0,
  `next_try` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `delivery` (`alert_id`,`channel`),
  KEY `ready` (`next_try`,`attempts`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Customers start unverified and can order immediately. Removed drivers retain their ID
-- with role archived_delivery and active=0 for order and collection history.
CREATE TABLE `users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) DEFAULT NULL,
  `email` varchar(190) DEFAULT NULL,
  `pass` varchar(255) DEFAULT NULL,
  `role` varchar(20) DEFAULT NULL,
  `active` tinyint(1) DEFAULT 1,
  `verified` tinyint(1) DEFAULT 0,
  `code` varchar(255) DEFAULT NULL,
  `expires` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO settings (id,data) VALUES
(1,'{"brand":"Ganraj Flour Mill","color":"#6135cf","accent":"#271549","background":"#ece2ff","logo":"","hideBrand":false,"hero":"atta-online.jpg","pins":"411001","fee":40,"free":499,"bannerVersion":1,"seconds":6,"banners":[{"image":"atta-online.jpg","headline":"Fresh from our mill","highlight":"Delivered in Pune","intro":"Choose a pack size and order online for home delivery.","visible":true}]}'),
(2,'{"mode":"off","cod":true}'),
(3,'{"dispatch":"full","otp":"Optional","methods":["Cash"],"proof":false,"instructions":""}');

INSERT INTO catalog_master (kind,label,preferred) VALUES
('unit','kg',1),('unit','g',0),('unit','pcs',0),('unit','litres',0),('unit','ml',0);

-- The first login replaces each temporary ID with a personal email and password.
INSERT INTO users (name,role,pass) VALUES
('Store owner','owner','$2y$10$b5Qqx1T.FtnRmUG25Jrm8Occu62EyKFuX5odNtia8QIZF316.c9/6'),
('Delivery driver','delivery','$2y$10$/zpwQ.fXFhuBnjcNF1f.LOZ9Ov7HLZpWbpK4Cb/EKnMfaPR4oX6vy'),
('Customer','customer','$2y$10$nDDL0i.aGT7Lh9ItE03rOewwjrixp2hRechrqkRl4miKo3DpAVb1K');
