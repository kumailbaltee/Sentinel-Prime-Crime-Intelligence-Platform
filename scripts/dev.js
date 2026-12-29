/**
 * Start the whole platform in one terminal.
 *
 *     npm run dev:all
 *
 * Each service's output is prefixed so they can be told apart, and Ctrl+C
 * stops all of them together. This is the easiest way to run the project from
 * the VS Code integrated terminal — the same thing the .vscode/tasks.json
 * compound task does, but in one panel.
 */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');

const COLOURS = {
    redis: '\x1b[38;5;208m',   // amber
    ml: '\x1b[38;5;141m',      // purple
    api: '\x1b[38;5;39m',      // indigo
    client: '\x1b[38;5;42m'    // green
};
const RESET = '\x1b[0m';
const DIM = '\x1b[2m';

const children = [];

/** Run a command, prefixing everything it prints. */
function run(name, command, args, cwd) {
    if (!fs.existsSync(cwd)) {
        console.log(`${DIM}[${name}] skipped - ${cwd} does not exist${RESET}`);
        return null;
    }

    console.log(`${COLOURS[name]}[${name}]${RESET} ${DIM}${command} ${args.join(' ')} (${path.relative(ROOT, cwd) || '.'})${RESET}`);

    const child = spawn(command, args, {
        cwd,
        shell: process.platform === 'win32',
        env: { ...process.env, FORCE_COLOR: '1' }
    });

    const prefix = `${COLOURS[name]}[${name}]${RESET} `;
    const pipe = (stream, target) => {
        stream.setEncoding('utf8');
        let buffer = '';
        stream.on('data', chunk => {
            buffer += chunk;
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop();
            lines.forEach(line => target.write(`${prefix}${line}\n`));
        });
    };
    pipe(child.stdout, process.stdout);
    pipe(child.stderr, process.stderr);

    child.on('exit', code => {
        if (code !== 0 && code !== null) {
            console.log(`${COLOURS[name]}[${name}]${RESET} stopped with code ${code}`);
        }
    });

    children.push(child);
    return child;
}

const redisExe = path.join(ROOT, 'tools', 'redis', 'redis-server.exe');
if (fs.existsSync(redisExe)) {
    run('redis', redisExe, ['--port', '6379'], path.join(ROOT, 'tools', 'redis'));
} else {
    console.log(`${DIM}[redis] skipped - no bundled binary, expecting a system service on 6379${RESET}`);
}

run('ml', 'python', ['app.py'], path.join(ROOT, 'apps', 'ml-service'));
run('api', 'node', ['index.js'], path.join(ROOT, 'apps', 'server'));
run('client', 'npm', ['start'], path.join(ROOT, 'apps', 'client'));

console.log('');
console.log(`${DIM}----------------------------------------------------------------${RESET}`);
console.log(`  Redis    localhost:6379`);
console.log(`  ML       localhost:8000`);
console.log(`  API      localhost:5000`);
console.log(`  Client   localhost:3000`);
console.log('');
console.log(`  Open http://localhost:3000`);
console.log(`  Register the first administrator from http://localhost:3000/register`);
console.log(`  Every later registration becomes a request for an administrator.`);
console.log(`${DIM}----------------------------------------------------------------${RESET}`);
console.log('');
console.log(`${DIM}Press Ctrl+C to stop everything.${RESET}`);

const shutdown = () => {
    console.log('\nStopping the platform…');
    children.forEach(child => {
        if (!child.killed) {
            try { child.kill(); } catch { /* already gone */ }
        }
    });
    setTimeout(() => process.exit(0), 400);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
