INSERT INTO categories (slug, label, parent_slug) VALUES ('group-manufacturing-industrial', 'Manufacturing & Industrial Production', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-materials-supply', 'Materials, Supply & Distribution', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-logistics', 'Shipping, Logistics & Warehousing', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-technology', 'Software & Technology', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-marketing-creative', 'Marketing & Creative', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-construction-engineering', 'Construction & Engineering', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-food-hospitality', 'Food, Beverage & Hospitality', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-healthcare', 'Healthcare & Medical', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-agriculture', 'Agriculture & Natural Resources', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-energy-environment', 'Energy & Environment', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-events-media', 'Events, Media & Creative Production', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-professional', 'Business & Professional Services', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('group-other', 'Other Business Services', NULL) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('manufacturing', 'Manufacturing', 'group-manufacturing-industrial') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('apparel-manufacturing', 'Apparel Manufacturing', 'group-manufacturing-industrial') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('food-processing', 'Food Processing', 'group-food-hospitality') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('raw-materials', 'Raw Materials', 'group-materials-supply') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('suppliers', 'Suppliers', 'group-materials-supply') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('logistics', 'Logistics', 'group-logistics') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('cold-chain-logistics', 'Cold-Chain Logistics', 'group-logistics') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('technology', 'Technology', 'group-technology') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('software-development', 'Software Development', 'group-technology') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('ui-ux-design', 'UI/UX Design', 'group-technology') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('digital-marketing', 'Digital Marketing', 'group-marketing-creative') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('packaging-and-printing', 'Packaging and Printing', 'group-materials-supply') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('construction', 'Construction', 'group-construction-engineering') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('hospitality-fit-out', 'Hospitality Fit-out', 'group-food-hospitality') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('engineering', 'Engineering', 'group-construction-engineering') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('accounting', 'Accounting', 'group-professional') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('legal-services', 'Legal Services', 'group-professional') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('consulting', 'Consulting', 'group-professional') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('recruitment', 'Recruitment', 'group-professional') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('equipment', 'Equipment', 'group-manufacturing-industrial') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('commercial-kitchen-equipment', 'Commercial Kitchen Equipment', 'group-food-hospitality') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('medical-equipment', 'Medical Equipment', 'group-healthcare') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('maintenance', 'Maintenance', 'group-manufacturing-industrial') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('professional-services', 'Professional Services', 'group-professional') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('agriculture-supply', 'Agriculture Supply', 'group-agriculture') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('renewable-energy', 'Renewable Energy', 'group-energy-environment') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('waste-and-recycling', 'Waste and Recycling', 'group-energy-environment') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('event-production', 'Event Production', 'group-events-media') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('fashion-product-development', 'Fashion Product Development', 'group-marketing-creative') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO categories (slug, label, parent_slug) VALUES ('other', 'Other', 'group-other') ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('manufacturer', 'Manufacturer / Factory', 'Produces finished or semi-finished goods, including contract / OEM manufacturing.', '["manufacturing","packaging-and-printing"]', 10) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('workshop', 'Workshop / Fabrication', 'CNC, welding, carpentry, custom fabrication, prototypes, and specialized shop work.', '["manufacturing","engineering","maintenance"]', 20) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('raw-material-supplier', 'Raw Material Supplier', 'Supplies materials, ingredients, grades, and bulk inputs.', '["raw-materials"]', 30) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('product-supplier', 'Product Supplier / Wholesaler', 'Wholesales or distributes finished products and SKUs.', '["suppliers"]', 40) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('distributor', 'Distributor / Importer / Exporter', 'Import, export, and distribution of goods across markets.', '["suppliers","logistics"]', 50) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('logistics', 'Shipping & Logistics', 'Freight, warehousing, customs, and distribution services.', '["logistics"]', 60) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('software-company', 'Software Company', 'Custom software, SaaS, apps, cloud, AI, and related technology delivery.', '["software-development","technology","ui-ux-design"]', 70) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('digital-agency', 'Marketing / Creative Agency', 'Branding, performance marketing, content, design, and creative production.', '["digital-marketing","ui-ux-design"]', 80) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('construction', 'Construction / Engineering', 'Contracting, fit-out, MEP, architecture-related delivery, and site works.', '["construction","engineering"]', 90) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('maintenance', 'Maintenance & Equipment', 'Maintenance, repair, equipment supply or rental.', '["maintenance","equipment"]', 100) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('professional-services', 'Professional Services', 'Accounting, legal, consulting, recruitment, and similar advisory firms.', '["accounting","legal-services","consulting","recruitment","professional-services"]', 110) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_types (slug, label, description, suggested_category_slugs_json, sort_order) VALUES ('other', 'Other Business Provider', 'Legitimate B2B providers that do not fit the seeded types yet.', '["other"]', 999) ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Contract manufacturing' FROM categories WHERE slug = 'manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Assembly' FROM categories WHERE slug = 'manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Private labeling' FROM categories WHERE slug = 'manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Prototyping' FROM categories WHERE slug = 'manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Apparel manufacturing' FROM categories WHERE slug = 'apparel-manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Cut and sew' FROM categories WHERE slug = 'apparel-manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Garment printing' FROM categories WHERE slug = 'apparel-manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Private labeling' FROM categories WHERE slug = 'apparel-manufacturing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Food processing' FROM categories WHERE slug = 'food-processing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Food packaging' FROM categories WHERE slug = 'food-processing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Private labeling' FROM categories WHERE slug = 'food-processing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Material sourcing' FROM categories WHERE slug = 'raw-materials' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Bulk supply' FROM categories WHERE slug = 'raw-materials' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Fabric sourcing' FROM categories WHERE slug = 'raw-materials' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Wholesale' FROM categories WHERE slug = 'suppliers' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Distribution' FROM categories WHERE slug = 'suppliers' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Import and export' FROM categories WHERE slug = 'suppliers' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Freight transport' FROM categories WHERE slug = 'logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Warehousing' FROM categories WHERE slug = 'logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Customs clearance' FROM categories WHERE slug = 'logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Last-mile delivery' FROM categories WHERE slug = 'logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Refrigerated transport' FROM categories WHERE slug = 'cold-chain-logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Cold storage' FROM categories WHERE slug = 'cold-chain-logistics' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Systems integration' FROM categories WHERE slug = 'technology' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'IoT' FROM categories WHERE slug = 'technology' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'IT infrastructure' FROM categories WHERE slug = 'technology' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Web development' FROM categories WHERE slug = 'software-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Mobile development' FROM categories WHERE slug = 'software-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'API integration' FROM categories WHERE slug = 'software-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Software maintenance' FROM categories WHERE slug = 'software-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'UI design' FROM categories WHERE slug = 'ui-ux-design' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'UX research' FROM categories WHERE slug = 'ui-ux-design' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Brand design' FROM categories WHERE slug = 'ui-ux-design' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Brand strategy' FROM categories WHERE slug = 'digital-marketing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Content production' FROM categories WHERE slug = 'digital-marketing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Performance marketing' FROM categories WHERE slug = 'digital-marketing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Custom packaging' FROM categories WHERE slug = 'packaging-and-printing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Printing' FROM categories WHERE slug = 'packaging-and-printing' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Civil works' FROM categories WHERE slug = 'construction' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Fit-out' FROM categories WHERE slug = 'construction' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'MEP' FROM categories WHERE slug = 'construction' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Hospitality fit-out' FROM categories WHERE slug = 'hospitality-fit-out' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Interior installation' FROM categories WHERE slug = 'hospitality-fit-out' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Engineering design' FROM categories WHERE slug = 'engineering' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Technical consulting' FROM categories WHERE slug = 'engineering' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Bookkeeping' FROM categories WHERE slug = 'accounting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Tax advisory' FROM categories WHERE slug = 'accounting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Audit' FROM categories WHERE slug = 'accounting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Legal advisory' FROM categories WHERE slug = 'legal-services' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Contract drafting' FROM categories WHERE slug = 'legal-services' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Business strategy' FROM categories WHERE slug = 'consulting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Operations consulting' FROM categories WHERE slug = 'consulting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Market research' FROM categories WHERE slug = 'consulting' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Recruitment' FROM categories WHERE slug = 'recruitment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Staffing' FROM categories WHERE slug = 'recruitment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Industrial equipment supply' FROM categories WHERE slug = 'equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Equipment installation' FROM categories WHERE slug = 'equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Equipment rental' FROM categories WHERE slug = 'equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Kitchen equipment supply' FROM categories WHERE slug = 'commercial-kitchen-equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Kitchen installation' FROM categories WHERE slug = 'commercial-kitchen-equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Medical equipment supply' FROM categories WHERE slug = 'medical-equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Biomedical maintenance' FROM categories WHERE slug = 'medical-equipment' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Preventive maintenance' FROM categories WHERE slug = 'maintenance' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Repair' FROM categories WHERE slug = 'maintenance' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Business process outsourcing' FROM categories WHERE slug = 'professional-services' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Training' FROM categories WHERE slug = 'professional-services' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Agricultural inputs' FROM categories WHERE slug = 'agriculture-supply' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Agricultural equipment' FROM categories WHERE slug = 'agriculture-supply' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Solar installation' FROM categories WHERE slug = 'renewable-energy' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Energy consulting' FROM categories WHERE slug = 'renewable-energy' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Waste collection' FROM categories WHERE slug = 'waste-and-recycling' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Recycling' FROM categories WHERE slug = 'waste-and-recycling' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Event planning' FROM categories WHERE slug = 'event-production' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Audio-visual production' FROM categories WHERE slug = 'event-production' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Pattern making' FROM categories WHERE slug = 'fashion-product-development' ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO provider_category_capabilities (category_slug, capability) SELECT slug, 'Fashion sampling' FROM categories WHERE slug = 'fashion-product-development' ON CONFLICT DO NOTHING;
