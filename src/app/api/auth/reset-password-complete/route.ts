import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { rateLimit } from '@/lib/rate-limit';
import { createNotification } from '@/lib/notifications';
import { logger } from '@/lib/logger';
import { getClientIp } from '@/lib/request-ip';
import { z } from 'zod';
import { resetPasswordCompleteSchema } from '@/lib/validations';

export async function POST(req: NextRequest) {
  try {
    // Rate limiting (T-AUTH-003)
    const ip = getClientIp(req);
    const limiter = await rateLimit(`reset_complete_${ip}`, 5, 60 * 60 * 1000); // 5 per hour

    if (limiter.isLimited) {
      return NextResponse.json(
        { error: 'Too many reset attempts. Please try again in an hour.' },
        { status: 429, headers: limiter.headers },
      );
    }

    const body = await req.json();
    const result = resetPasswordCompleteSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ error: result.error.issues[0].message }, { status: 400 });
    }

    const { email, token, newPassword } = result.data;

    // Hash the received token to compare with the one stored in DB
    const hashedResetToken = crypto.createHash('sha256').update(token).digest('hex');

    // Find user with the hashed reset token
    const user = await db.user.findFirst({
      where: {
        email,
        resetToken: hashedResetToken,
        resetTokenExpiry: {
          gt: new Date(), // Token must not be expired
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'Invalid or expired reset token' }, { status: 400 });
    }

    // Hash the new password
    const hashedPassword = await bcrypt.hash(newPassword, 14);

    // Update the user's password and clear the reset token. Stamping
    // passwordChangedAt revokes every JWT issued before now (the jwt callback
    // rejects tokens older than this timestamp), so a stolen session cannot
    // outlive the reset.
    await db.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        passwordChangedAt: new Date(),
        resetToken: null,
        resetTokenExpiry: null,
        // Clearing the brute-force state lets a user who was locked out after
        // retrying an old password actually sign in with the new one instead
        // of remaining locked for the rest of the window.
        failedAttempts: 0,
        lockoutUntil: null,
      },
    });

    // Create system notification for security
    await createNotification({
      userId: user.id,
      type: 'SYSTEM_ALERT',
      title: 'Password Changed',
      message:
        "Your account password was recently changed. If this wasn't you, please contact support immediately.",
    });

    return NextResponse.json({ message: 'Password has been reset successfully' }, { status: 200 });
  } catch (error) {
    logger.error('[Password Reset Complete] Error', {}, error as Error);
    return NextResponse.json({ error: 'An error occurred' }, { status: 500 });
  }
}
