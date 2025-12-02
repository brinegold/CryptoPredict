"use server";

import bcrypt from "bcryptjs";

/**
 * Server Action to verify admin password using bcrypt
 * Password hash is stored in environment variable ADMIN_PASSWORD_HASH
 */
export async function verifyAdminPassword(password: string): Promise<boolean> {
    const passwordHash = process.env.ADMIN_PASSWORD_HASH;
    console.log(passwordHash);

    if (!passwordHash) {
        console.error("ADMIN_PASSWORD_HASH environment variable is not set");
        return false;
    }

    try {
        // Trim whitespace from password input
        const trimmedPassword = password.trim();
        const isValid = await bcrypt.compare(trimmedPassword, passwordHash);
        return isValid;
    } catch (error) {
        console.error("Error verifying password:", error);
        return false;
    }
}
