/**
 * Script de Instalacao do Modulo Pluggor Whatsapp
 */

const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

async function install() {
    const prisma = new PrismaClient();

    try {
        const moduleJsonPath = path.join(__dirname, 'module.json');
        if (!fs.existsSync(moduleJsonPath)) {
            throw new Error(`module.json nao encontrado em ${moduleJsonPath}`);
        }
        const moduleDef = JSON.parse(fs.readFileSync(moduleJsonPath, 'utf8'));

        console.log(`\n📦 Instalando modulo: ${moduleDef.displayName || moduleDef.name} (${moduleDef.name})...`);

        const moduleData = {
            slug: moduleDef.name,
            name: moduleDef.displayName || moduleDef.name,
            version: moduleDef.version,
            description: moduleDef.description,
            status: 'installed',
            hasBackend: true,
            hasFrontend: true,
            installedAt: new Date(),
            activatedAt: null
        };

        const moduleRecord = await prisma.module.upsert({
            where: { slug: moduleDef.name },
            update: moduleData,
            create: moduleData
        });
        console.log(`✅ Modulo registrado com ID: ${moduleRecord.id}`);

        if (moduleDef.menus && Array.isArray(moduleDef.menus)) {
            for (const menu of moduleDef.menus) {
                const existingMenu = await prisma.moduleMenu.findFirst({
                    where: {
                        moduleId: moduleRecord.id,
                        route: menu.route
                    }
                });

                const menuData = {
                    moduleId: moduleRecord.id,
                    label: menu.label,
                    route: menu.route,
                    icon: menu.icon || 'MessageSquare',
                    order: menu.order || 0,
                    permission: menu.permission || null,
                    isUserMenu: true
                };

                if (existingMenu) {
                    await prisma.moduleMenu.update({
                        where: { id: existingMenu.id },
                        data: menuData
                    });
                } else {
                    await prisma.moduleMenu.create({
                        data: menuData
                    });
                }
            }
        }

        // Habilitar para todos os tenants exceto master
        const tenants = await prisma.tenant.findMany({
            where: { isMasterTenant: false },
            select: { id: true, nomeFantasia: true }
        });

        for (const tenant of tenants) {
            await prisma.moduleTenant.upsert({
                where: {
                    moduleId_tenantId: {
                        moduleId: moduleRecord.id,
                        tenantId: tenant.id
                    }
                },
                update: { enabled: true },
                create: {
                    moduleId: moduleRecord.id,
                    tenantId: tenant.id,
                    enabled: true
                }
            });
        }

        // Também habilitar para a master tenant
        const masterTenant = await prisma.tenant.findFirst({
            where: { isMasterTenant: true }
        });
        if (masterTenant) {
            await prisma.moduleTenant.upsert({
                where: {
                    moduleId_tenantId: {
                        moduleId: moduleRecord.id,
                        tenantId: masterTenant.id
                    }
                },
                update: { enabled: true },
                create: {
                    moduleId: moduleRecord.id,
                    tenantId: masterTenant.id,
                    enabled: true
                }
            });
        }

        console.log('🎉 INSTALACAO CONCLUIDA COM SUCESSO!');

    } catch (error) {
        console.error('\n❌ INSTALACAO FALHOU!');
        console.error('Erro:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

install();
