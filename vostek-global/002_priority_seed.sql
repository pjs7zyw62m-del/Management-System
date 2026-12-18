BEGIN;
-- Candidate starter records, not verified training labels. Dates intentionally omitted.
INSERT INTO vostek_global.countries (code,alpha2,name,source_url) VALUES
('USA','US','United States','https://www.iso.org/iso-3166-country-codes.html'),
('GBR','GB','United Kingdom','https://www.iso.org/iso-3166-country-codes.html'),
('DEU','DE','Germany','https://www.iso.org/iso-3166-country-codes.html'),
('FRA','FR','France','https://www.iso.org/iso-3166-country-codes.html'),
('JPN','JP','Japan','https://www.iso.org/iso-3166-country-codes.html'),
('CAN','CA','Canada','https://www.iso.org/iso-3166-country-codes.html'),
('AUS','AU','Australia','https://www.iso.org/iso-3166-country-codes.html'),
('UKR','UA','Ukraine','https://www.iso.org/iso-3166-country-codes.html'),
('RUS','RU','Russia','https://www.iso.org/iso-3166-country-codes.html'),
('CHN','CN','China','https://www.iso.org/iso-3166-country-codes.html'),
('KOR','KR','South Korea','https://www.iso.org/iso-3166-country-codes.html'),
('IND','IN','India','https://www.iso.org/iso-3166-country-codes.html'),
('ISR','IL','Israel','https://www.iso.org/iso-3166-country-codes.html'),
('TUR','TR','Türkiye','https://www.iso.org/iso-3166-country-codes.html'),
('POL','PL','Poland','https://www.iso.org/iso-3166-country-codes.html')
ON CONFLICT DO NOTHING;
INSERT INTO vostek_global.military_branches (id,country_code,name,category) VALUES
('USA_ARMY','USA','U.S. Army','army'),
('USA_USMC','USA','U.S. Marine Corps','marines'),
('USA_NAVY','USA','U.S. Navy','navy'),
('USA_USAF','USA','U.S. Air Force','air_force'),
('GBR_ARMY','GBR','British Army','army'),
('GBR_RM','GBR','Royal Marines','marines'),
('DEU_HEER','DEU','German Army','army'),
('FRA_ARMEE','FRA','French Army','army'),
('JPN_JGSDF','JPN','Japan Ground Self-Defense Force','army')
ON CONFLICT DO NOTHING;
INSERT INTO vostek_global.uniform_types (id,branch_id,name,category) VALUES
('USA_ACU','USA_ARMY','Army Combat Uniform','combat'),
('USA_MCCUU','USA_USMC','Marine Corps Combat Utility Uniform','combat'),
('USA_NWU_III','USA_NAVY','Navy Working Uniform Type III','working'),
('USA_NWU_II','USA_NAVY','Navy Working Uniform Type II','working'),
('USA_USAF_OCP','USA_USAF','OCP Utility Uniform','combat'),
('GBR_PCS','GBR_ARMY','Personal Clothing System','combat'),
('GBR_RM_PCS','GBR_RM','Personal Clothing System','combat'),
('DEU_FELDANZUG','DEU_HEER','Feldanzug Tarndruck','combat')
ON CONFLICT DO NOTHING;
INSERT INTO vostek_global.uniform_pattern_links (uniform_id,pattern_id) VALUES
('USA_ACU','OCP'),
('USA_ACU','UCP_LEGACY'),
('USA_MCCUU','MARPAT_WOODLAND'),
('USA_MCCUU','MARPAT_DESERT'),
('USA_NWU_III','AOR2'),
('USA_NWU_II','AOR1'),
('USA_USAF_OCP','OCP'),
('GBR_PCS','MTP'),
('GBR_RM_PCS','MTP'),
('DEU_FELDANZUG','FLECKTARN_5COLOR'),
('DEU_FELDANZUG','TROPENTARN_3COLOR')
ON CONFLICT DO NOTHING;
COMMIT;
