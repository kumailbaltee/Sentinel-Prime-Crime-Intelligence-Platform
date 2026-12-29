/**
 * Feature test — the client's wiring.
 *
 *   node tests/e2e/client-contract.feature.test.js
 *
 * The other suites drive the API over HTTP, so they cannot see a mistake in
 * the *client* — a page that calls a service method that does not exist, a
 * route that is not registered, or a permission the server does not define.
 * Those are the errors that reach the browser and turn into a dead button.
 *
 * This suite reads the client source and checks the three contracts that
 * hold the interface to the platform together:
 *
 *   1. every `someService.method()` call resolves to a real method
 *   2. every permission the client asks for exists in the server matrix
 *   3. every route the client links to is registered in App.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const CLIENT_SRC = path.join(ROOT, 'apps', 'client', 'src');
const parser = require(path.join(ROOT, 'apps', 'client', 'node_modules', '@babel', 'parser'));
const { ALL_PERMISSIONS } = require(path.join(ROOT, 'apps', 'server', 'config', 'permissions'));

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

/** Every source file under the client, with its parsed AST. */
const readSources = () => {
    const files = [];
    (function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(p);
            else if (/\.jsx?$/.test(entry.name)) files.push(p);
        }
    })(CLIENT_SRC);

    return files.map(file => {
        const code = fs.readFileSync(file, 'utf8');
        let ast = null;
        try {
            ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
        } catch (err) {
            console.log(`  FAIL  ${path.relative(ROOT, file)} parses  ${err.message}`);
            fail++;
        }
        return { file, code, ast, rel: path.relative(ROOT, file).replace(/\\/g, '/') };
    });
};

/** Walk an AST, calling the visitor for every node. */
const walk = (node, visit) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => walk(n, visit)); return; }
    if (typeof node.type !== 'string') return;
    visit(node);
    for (const key of Object.keys(node)) {
        if (key === 'loc' || key === 'start' || key === 'end' || key === 'leadingComments') continue;
        walk(node[key], visit);
    }
};

/** The default-exported object's method names in a service module. */
const serviceMethods = (source) => {
    if (!source.ast) return null;
    let exported = null;
    walk(source.ast, node => {
        if (node.type === 'ExportDefaultDeclaration' && node.declaration.type === 'Identifier') {
            exported = node.declaration.name;
        }
    });
    if (!exported) return null;

    let methods = null;
    walk(source.ast, node => {
        if (node.type !== 'VariableDeclarator' || node.id.name !== exported) return;
        if (node.init?.type !== 'ObjectExpression') return;
        methods = new Set();
        for (const prop of node.init.properties) {
            if (prop.type === 'ObjectMethod') methods.add(prop.key.name || prop.key.value);
            else if (prop.type === 'ObjectProperty') {
                const key = prop.key.name || prop.key.value;
                if (key) methods.add(key);
            }
        }
    });
    return methods;
};

(async () => {
    try {
        const sources = readSources();
        check('every client source file parses', sources.every(s => s.ast),
            `${sources.filter(s => !s.ast).length} did not parse`);

        const byPath = new Map(sources.map(s => [s.rel, s]));

        // ── 1. Service methods exist ──────────────────────────────────────
        console.log('\n=== Service methods ===');

        // Which local name maps to which service module.
        const serviceAliases = new Map();   // alias -> resolved source
        for (const s of sources) {
            if (!s.ast) continue;
            for (const node of s.ast.program.body) {
                if (node.type !== 'ImportDeclaration') continue;
                const spec = node.source.value;
                if (!spec.startsWith('.')) continue;
                // A relative import omits the .js extension.
                const withExtension = spec.endsWith('.js') ? spec : `${spec}.js`;
                const resolved = path.posix.normalize(
                    path.posix.join(path.posix.dirname(s.rel), withExtension)
                );
                if (!path.posix.basename(resolved).endsWith('Service.js')) continue;
                const target = byPath.get(resolved);
                if (!target) continue;
                // Only the *default* export is the service object. A named
                // import such as `api` from authService is the axios
                // instance, not a service.
                const defaultSpecifier = node.specifiers.find(
                    sp => sp.type === 'ImportDefaultSpecifier'
                );
                if (defaultSpecifier) {
                    serviceAliases.set(defaultSpecifier.local.name, target);
                }
            }
        }
        check('the client imports its service modules', serviceAliases.size >= 6,
            `aliases=${serviceAliases.size}`);

        const methodCache = new Map();
        const missingCalls = [];
        for (const s of sources) {
            if (!s.ast) continue;
            walk(s.ast, node => {
                if (node.type !== 'CallExpression') return;
                const callee = node.callee;
                if (callee.type !== 'MemberExpression') return;
                if (callee.object.type !== 'Identifier') return;
                if (callee.computed) return;
                const target = serviceAliases.get(callee.object.name);
                if (!target) return;
                const method = callee.property.name;
                if (!methodCache.has(target.rel)) {
                    methodCache.set(target.rel, serviceMethods(target));
                }
                const methods = methodCache.get(target.rel);
                if (!methods) return;   // not an object-shaped service export
                if (!methods.has(method)) {
                    missingCalls.push(`${s.rel} -> ${callee.object.name}.${method}()`);
                }
            });
        }
        check('every service call resolves to a real method', missingCalls.length === 0,
            missingCalls.join(' | '));

        // The new access-request methods specifically — the ones the
        // administration screen depends on.
        const adminService = [...serviceAliases.values()].find(s => s.rel.endsWith('adminService.js'));
        const adminMethods = adminService ? serviceMethods(adminService) : null;
        check('the admin service exposes the access-request methods',
            !!adminMethods && ['getAccessRequests', 'approveRequest', 'rejectRequest']
                .every(m => adminMethods.has(m)),
            adminMethods ? [...adminMethods].join(', ') : 'no admin service');

        // ── 2. The permissions the client asks for exist ──────────────────
        console.log('\n=== Permissions ===');
        const askedPermissions = new Set();
        for (const s of sources) {
            if (!s.ast) continue;
            walk(s.ast, node => {
                // <RoleRoute permission="cases.read" /> and
                // { permission: 'cases.read' } in the navigation table.
                if (node.type === 'JSXAttribute' && node.name.name === 'permission') {
                    const value = node.value?.value;
                    if (typeof value === 'string') askedPermissions.add(value);
                }
                if (node.type === 'ObjectProperty' && node.key?.name === 'permission' &&
                    node.value?.type === 'StringLiteral') {
                    askedPermissions.add(node.value.value);
                }
            });
        }
        check('the client asks for permissions', askedPermissions.size > 0,
            `count=${askedPermissions.size}`);

        const unknown = [...askedPermissions].filter(p => !ALL_PERMISSIONS.includes(p));
        check('every permission the client asks for exists in the server matrix',
            unknown.length === 0, unknown.join(', '));

        // ── 3. The routes the client links to are registered ──────────────
        console.log('\n=== Routes ===');
        const appSource = byPath.get('apps/client/src/App.js');
        const registered = new Set();
        if (appSource?.ast) {
            walk(appSource.ast, node => {
                if (node.type === 'JSXAttribute' && node.name.name === 'path' &&
                    typeof node.value?.value === 'string') {
                    registered.add(node.value.value);
                }
            });
        }
        check('the router registers the application routes', registered.size >= 15,
            `count=${registered.size}`);

        const linked = new Set();
        for (const s of sources) {
            if (!s.ast) continue;
            walk(s.ast, node => {
                // <NavLink to="/admin/requests" /> and navigate('/register').
                if (node.type === 'JSXAttribute' && node.name.name === 'to' &&
                    typeof node.value?.value === 'string') {
                    linked.add(node.value.value);
                }
                if (node.type === 'CallExpression' && node.callee.type === 'Identifier' &&
                    node.callee.name === 'navigate' && node.arguments[0]?.type === 'StringLiteral') {
                    linked.add(node.arguments[0].value);
                }
            });
        }
        const unregistered = [...linked].filter(r => !registered.has(r) && !r.startsWith('/reset-password?') && r !== '/');
        check('every route the client links to is registered', unregistered.length === 0,
            unregistered.join(', '));

        check('the landing page is registered at the root', registered.has('/'), [...registered].join(', '));
        check('the access-request screen is registered', registered.has('/admin/requests'),
            [...registered].join(', '));
    } catch (err) {
        fail++;
        console.log('  FAIL  suite error: ' + err.message);
    }

    console.log('');
    console.log('==========================================');
    console.log(`  PASSED: ${pass}    FAILED: ${fail}`);
    console.log('==========================================');
    process.exit(fail === 0 ? 0 : 1);
})();
