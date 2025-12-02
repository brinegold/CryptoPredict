const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '.env.local');
const correctHash = '$2a$10$eqHQCZwRmNKOvIUPme6nsevXaQeUC8KKc8xqO3bAdEz/Dcmj5BzJS';

// Write without any quotes or extra characters
const envContent = `ADMIN_PASSWORD_HASH=${correctHash}`;

fs.writeFileSync(envPath, envContent, 'utf8');
console.log('✅ .env.local fixed!');
console.log(`Content: ADMIN_PASSWORD_HASH=${correctHash}`);
console.log('\nRestart your dev server now.');
