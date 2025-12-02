const bcrypt = require('bcryptjs');

// Change this to your desired admin password
const PASSWORD = 'admin123';

async function generateHash() {
    try {
        const hash = await bcrypt.hash(PASSWORD, 10);
        console.log('Generated bcrypt hash:');
        console.log(hash);
        console.log('\nAdd this to your .env.local file:');
        console.log(`ADMIN_PASSWORD_HASH=${hash}`);
    } catch (error) {
        console.error('Error generating hash:', error);
    }
}

generateHash();
