'use server';

import { unstable_rethrow } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  markAllNotificationsRead,
  markNotificationRead
} from '@blinkera/database/notifications';
import { redirectWithMessage } from './locale-redirect';
import { logServerError } from './logger';
import { readVerifiedAccount } from './organization-session';

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

export async function markNotificationReadAction(formData: FormData) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectWithMessage('/notifications', 'error', 'flash.notificationsUnavailable');
  }
  if (access.status !== 'ready') {
    throw new Error('Expected ready account access after redirect.');
  }

  try {
    await markNotificationRead(database(), {
      userId: access.userId,
      notificationId: formString(formData, 'notificationId')
    });
    await redirectWithMessage('/notifications', 'notice', 'flash.notificationRead');
  } catch (error) {
    unstable_rethrow(error);
    logServerError('notifications.mark_read_failed', 'account', error);
    await redirectWithMessage('/notifications', 'error', 'flash.notificationsUnavailable');
  }
}

export async function markAllNotificationsReadAction() {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectWithMessage('/notifications', 'error', 'flash.notificationsUnavailable');
  }
  if (access.status !== 'ready') {
    throw new Error('Expected ready account access after redirect.');
  }

  try {
    await markAllNotificationsRead(database(), { userId: access.userId });
    await redirectWithMessage('/notifications', 'notice', 'flash.notificationsRead');
  } catch (error) {
    unstable_rethrow(error);
    logServerError('notifications.mark_all_read_failed', 'account', error);
    await redirectWithMessage('/notifications', 'error', 'flash.notificationsUnavailable');
  }
}
