export const appIcons = ['classic', 'indigo', 'graphite'] as const
export type AppIcon = (typeof appIcons)[number]
export const defaultAppIcon: AppIcon = 'classic'
