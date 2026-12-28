import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,32}$/);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const label = z.string().trim().min(1).max(48).regex(/^[^\p{Cc}\p{Cf}]+$/u);
export const brandSchema = z.strictObject({
  id, name: label, colors: z.tuple([color, color, color]),
  logo: z.string().max(22000).regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/).optional(),
});
export type Brand = z.infer<typeof brandSchema>;
export const themeSchema = z.strictObject({
  brand: id, font: z.enum(["sans-serif","serif","monospace"]), attribution: label,
  showLogo: z.boolean(),
});
export type Theme = z.infer<typeof themeSchema>;
export type Scope = { key: string; brands: Brand[] };
export type Style = { brand: Brand; theme: Theme; shots?: boolean };

export function resolveStyle(scope: Scope, theme: Theme): Style | null {
  const brand = scope.brands.find(b => b.id === theme.brand);
  if (!brand || (theme.showLogo && !brand.logo)) return null;
  return { brand, theme };
}

// Never accept, store or decode an arbitrary logo. Only an exact copy of the
// operator-approved PNG may select that brand's logo.
export function acceptLogo(theme: Theme, brand: Brand, candidate: string): Theme {
  return theme.brand === brand.id && brand.logo && candidate === brand.logo
    ? { ...theme, showLogo: true } : theme;
}
