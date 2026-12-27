import {
  defaultNetwork,
  dnsProviders,
  normalizeProxyEndpoint,
  normalizeRoutingDomain,
  proxyProtocols,
} from './network'
import { z } from 'zod'
import { appIcons, defaultAppIcon } from './app-icon'
import { aiProviders, defaultAISettings, validAIBaseURL } from './ai'
import { engines, layouts, maxAddressLength, webURL, workspaceIcons } from './model'
import {
  ambientPalettes,
  ambientScopes,
  defaultChrome,
  effects,
  fonts,
  languages,
  maxSavedThemes,
  maxThemeNameLength,
  pulseModes,
  styles,
  toolbarItems,
  wallpapers,
} from './appearance'

export const address = z
  .string()
  .max(maxAddressLength)
  .refine((value) => !!webURL(value), 'Expected HTTP(S) URL')

export const color = z.string().regex(/^#[0-9a-f]{6}$/i)
export const themeSchema = z.strictObject({
  mode: z.enum(['system', 'light', 'dark']),
  accent: color,
  background: z.union([color, z.literal('')]),
  gradient: z.boolean(),
  transparency: z.boolean(),
  radius: z.number().int().min(0).max(24),
  fontSize: z.number().int().min(11).max(18),
  animation: z.boolean(),
  css: z.string().max(20000),
})
export const chromeSchema = z.strictObject({
  style: z.enum(styles),
  font: z.enum(fonts),
  wallpaper: z.enum(wallpapers),
  effects: z.enum(effects),
  ambientPalette: z.enum(ambientPalettes).default('gemini'),
  ambientScope: z.enum(ambientScopes).default('start'),
  ambientIntensity: z.number().int().min(0).max(100).default(62),
  pulse: z.enum(pulseModes).default('subtle'),
  toolbar: z
    .array(z.enum(toolbarItems))
    .max(toolbarItems.length)
    .refine((items) => new Set(items).size === items.length, 'Duplicate toolbar items'),
  language: z.enum(languages),
})

const preferencesSchema = z.strictObject({
  theme: themeSchema,
  layout: z.enum(layouts),
  addressPosition: z.enum(['top', 'bottom', 'side']),
  sidebarWidth: z.number().int().min(168).max(420),
  sidebarCollapsed: z.boolean(),
  compact: z.boolean(),
  zen: z.boolean(),
  tabHeight: z.number().int().min(28).max(48),
  search: z.custom<keyof typeof engines>(
    (value) => typeof value === 'string' && Object.hasOwn(engines, value),
  ),
  restore: z.boolean(),
  unloadMinutes: z.number().int().min(0).max(120),
  liveTabTarget: z.number().int().min(0).max(24),
  backgroundTabs: z.boolean(),
  greeting: z.string().max(80),
  recent: z.boolean(),
  askDownloads: z.boolean(),
  permissionPrompts: z.boolean(),
  showQuickLinks: z.boolean(),
  bookmarksBar: z.boolean(),
  touchIdVault: z.boolean(),
})

export const appearanceSchema = preferencesSchema
  .pick({
    theme: true,
    layout: true,
    addressPosition: true,
    compact: true,
    sidebarWidth: true,
    tabHeight: true,
    sidebarCollapsed: true,
  })
  .extend({
    chrome: chromeSchema.omit({ language: true }).extend({
      effects: z.enum(effects).default('ambient'),
      ambientPalette: z.enum(ambientPalettes).default('gemini'),
      ambientScope: z.enum(ambientScopes).default('start'),
      ambientIntensity: z.number().int().min(0).max(100).default(62),
      pulse: z.enum(pulseModes).default('subtle'),
    }),
  })

export const themeName = z.string().trim().min(1).max(maxThemeNameLength)
export const savedThemeSchema = z.strictObject({
  name: themeName,
  value: appearanceSchema,
})

export const routingSchema = z
  .strictObject({
    enabled: z.boolean(),
    protocol: z.enum(proxyProtocols),
    endpoint: z
      .string()
      .max(260)
      .refine((value) => !value || normalizeProxyEndpoint(value) === value),
    domains: z
      .array(
        z
          .string()
          .max(253)
          .refine((value) => normalizeRoutingDomain(value) === value),
      )
      .max(64)
      .refine((values) => values.length === new Set(values).size),
  })
  .refine((value) => !value.enabled || (!!value.endpoint && value.domains.length > 0))

export const networkSchema = z.strictObject({
  blockAds: z.boolean(),
  routing: routingSchema,
  dns: z.enum(dnsProviders),
})

export const aiSettingsSchema = z.strictObject({
  provider: z.enum(aiProviders),
  baseUrl: z
    .string()
    .trim()
    .max(300)
    .refine((value) => validAIBaseURL(value), 'Expected HTTPS or loopback HTTP URL'),
  model: z.string().trim().min(1).max(120),
})

export const settingsSchema = preferencesSchema.extend({
  appIcon: z.enum(appIcons),
  network: networkSchema,
  ai: aiSettingsSchema,
  chrome: chromeSchema,
  profileName: z.string().trim().max(40),
  setupComplete: z.boolean(),
  appearances: z
    .array(savedThemeSchema)
    .max(maxSavedThemes)
    .refine(
      (items) => new Set(items.map(({ name }) => name)).size === items.length,
      'Duplicate appearance names',
    ),
})

export const id = z.string().min(1).max(100)
export const workspaceSchema = z.strictObject({
  id,
  name: z.string().trim().min(1).max(45),
  color,
  icon: z.enum(workspaceIcons),
})

export const tabSchema = z.strictObject({
  id,
  workspaceId: id,
  url: z.union([address, z.literal('')]),
  title: z.string().max(512),
  pinned: z.boolean(),
  muted: z.boolean(),
  zoom: z.number().min(0.5).max(3),
})
export const sessionSchema = z.strictObject({
  tabs: z.array(tabSchema).max(800),
  active: z.record(id, id),
  workspaceId: id,
})
export const entrySchema = z.strictObject({
  id,
  title: z.string().max(512),
  url: address,
  at: z.number().nonnegative(),
})
export const databaseSchema = z.strictObject({
  version: z.literal(1),
  settings: settingsSchema.extend({
    appIcon: settingsSchema.shape.appIcon.default(defaultAppIcon),
    network: networkSchema.default(defaultNetwork),
    ai: aiSettingsSchema.default(defaultAISettings),
    bookmarksBar: preferencesSchema.shape.bookmarksBar.default(true),
    touchIdVault: preferencesSchema.shape.touchIdVault.default(false),
    liveTabTarget: preferencesSchema.shape.liveTabTarget.default(8),
    chrome: chromeSchema
      .extend({ effects: z.enum(effects).default('ambient') })
      .default(defaultChrome),
    profileName: z.string().trim().max(40).default(''),
    setupComplete: z.boolean().default(true),
    appearances: settingsSchema.shape.appearances.default([]),
  }),
  workspaces: z.array(workspaceSchema).min(1).max(100),
  session: sessionSchema,
  bookmarks: z.array(entrySchema).max(2000),
  history: z.array(entrySchema).max(1500),
})
