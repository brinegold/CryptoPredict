const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '.env.local');
const correctHash = '$2a$10$eqHQCZwRmNKOvIUPme6nsevXaQeUC8KKc8xqO3bAdEz/Dcmj5BzJS';

const envContent = `ADMIN_PASSWORD_HASH=${correctHash}\n`;

fs.writeFileSync(envPath, envContent, 'utf8');
console.log('✅ .env.local updated with correct hash!');
console.log(`Hash: ${correctHash}`);
console.log('Password: admin');
console.log('\nRestart your dev server for changes to take effect.');
