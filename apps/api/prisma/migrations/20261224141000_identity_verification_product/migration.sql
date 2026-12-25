INSERT INTO "CommerceProduct" ("id", "code", "name", "kind", "active", "createdAt", "updatedAt")
VALUES (md5('commerce-product-IDENTITY_VERIFICATION'), 'IDENTITY_VERIFICATION', 'NIN and BVN verification', 'IDENTITY_VERIFICATION'::"CommerceProductKind", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "ProviderProduct" ("id", "providerId", "productId", "externalCode", "active", "createdAt", "updatedAt")
VALUES (md5('provider-product-KTECH-IDENTITY_VERIFICATION'), md5('provider-KTECH'), md5('commerce-product-IDENTITY_VERIFICATION'), 'verification-nin-bvn', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("providerId", "productId") DO NOTHING;
