import { theme as antTheme, type ThemeConfig } from 'antd';
import type { ResolvedTheme } from './ThemeContext';
import { harmonyDarkPalette, harmonyPalette } from './palette';

export function getHarmonyTheme(mode: ResolvedTheme): ThemeConfig {
  const isDark = mode === 'dark';
  const p = isDark ? harmonyDarkPalette : harmonyPalette;

  return {
    algorithm: isDark ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
    token: {
      colorPrimary: p.brand,
      colorPrimaryHover: p.brandHover,
      colorPrimaryActive: p.brandActive,
      colorBgLayout: p.bgCanvas,
      colorBgContainer: p.bgSurface,
      colorBgElevated: isDark ? harmonyDarkPalette.bgElevated : harmonyPalette.bgSurface,
      colorText: p.ink1,
      colorTextSecondary: p.ink3,
      colorTextTertiary: p.inkLabel,
      colorTextLightSolid: p.brandOnSolid,
      colorBorder: p.borderControl,
      colorBorderSecondary: p.borderRow,
      colorSuccess: p.mintAccent,
      colorWarning: p.peachAccent,
      colorError: p.coralAccent,
      borderRadius: 12,
      borderRadiusLG: 16,
      borderRadiusSM: 8,
      fontFamily: "Inter, 'Segoe UI', system-ui, -apple-system, sans-serif",
      fontSize: 14,
      controlHeight: 40,
      controlHeightLG: 44,
      controlHeightSM: 32,
    },
    components: {
      Button: {
        fontWeight: 600,
        borderRadius: 12,
        controlHeight: 44,
        paddingInline: 18,
        primaryColor: p.brandOnSolid,
        defaultBorderColor: p.borderControl,
        defaultColor: p.ink1,
        defaultBg: p.bgSurface,
        primaryShadow: 'none',
      },
      Input: {
        borderRadius: 8,
        controlHeight: 44,
        colorBgContainer: isDark ? harmonyDarkPalette.bgElevated : p.bgSurface,
        activeBorderColor: p.brand,
        hoverBorderColor: p.brandHoverBorder,
      },
      InputNumber: {
        borderRadius: 8,
        controlHeight: 44,
        colorBgContainer: isDark ? harmonyDarkPalette.bgElevated : p.bgSurface,
      },
      Select: {
        borderRadius: 8,
        controlHeight: 44,
        colorBgContainer: isDark ? harmonyDarkPalette.bgElevated : p.bgSurface,
      },
      Modal: {
        borderRadiusLG: 16,
        paddingContentHorizontalLG: 28,
        titleFontSize: 18,
        titleColor: p.ink1,
        contentBg: isDark ? harmonyDarkPalette.bgSurface : p.bgSurface,
        headerBg: isDark ? harmonyDarkPalette.bgSurface : p.bgSurface,
      },
      Dropdown: {
        colorBgElevated: isDark ? harmonyDarkPalette.bgElevated : p.bgSurface,
      },
      Table: {
        headerBg: p.bgSurface,
        headerColor: p.inkLabel,
        headerSplitColor: 'transparent',
        borderColor: p.borderRow,
        rowHoverBg: p.bgActiveRow,
        cellPaddingBlock: 14,
        cellPaddingInline: 14,
      },
      Tabs: {
        inkBarColor: p.brand,
        itemActiveColor: p.brand,
        itemSelectedColor: p.brand,
        itemColor: p.ink3,
      },
    },
  };
}

export const harmonyTheme: ThemeConfig = getHarmonyTheme('light');
