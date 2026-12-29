const fs = require('fs');
const path = require('path');

function replaceInDir(dir) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
            replaceInDir(fullPath);
        } else if (fullPath.endsWith('.js')) {
            let content = fs.readFileSync(fullPath, 'utf8');
            let changed = false;

            if (content.includes('req.user.userID')) {
                content = content.replace(/req\.user\.userID/g, 'req.user.id');
                changed = true;
            }

            if (content.includes('process.env.JWT_SECRET || "secret_key"')) {
                content = content.replace(/process\.env\.JWT_SECRET\s*\|\|\s*"secret_key"/g, 'process.env.JWT_SECRET');
                changed = true;
            }
            if (content.includes("process.env.JWT_SECRET || 'secret_key'")) {
                content = content.replace(/process\.env\.JWT_SECRET\s*\|\|\s*'secret_key'/g, 'process.env.JWT_SECRET');
                changed = true;
            }

            if (changed) {
                fs.writeFileSync(fullPath, content, 'utf8');
                console.log(`Updated ${fullPath}`);
            }
        }
    }
}

replaceInDir(path.join(__dirname, 'src'));
console.log('Mass replacement completed.');
