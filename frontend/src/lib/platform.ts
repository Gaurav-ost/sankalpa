import { Capacitor } from '@capacitor/core';

export const platformName: string = Capacitor.getPlatform();
export const isNative: boolean = Capacitor.isNativePlatform();
export const isAndroid: boolean = platformName === 'android';
