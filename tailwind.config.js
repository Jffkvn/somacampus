/** @type {import('tailwindcss').Config} */
import tailwindcssAnimate from 'tailwindcss-animate';

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./phone-app/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Brand palette primitives
        brand: {
          teal: 'rgb(var(--color-primary-rgb) / <alpha-value>)',
          tealLight: '#128282',
          tealDark: 'rgb(var(--color-primary-hover-rgb) / <alpha-value>)',
        },
        'soma-teal': 'rgb(var(--soma-teal-rgb) / <alpha-value>)',
        sunshine: 'rgb(var(--sunshine-rgb) / <alpha-value>)',
        'chalk-coral': 'rgb(var(--chalk-coral-rgb) / <alpha-value>)',
        'deep-coral': 'rgb(var(--deep-coral-rgb) / <alpha-value>)',
        mint: 'rgb(var(--mint-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        grass: 'rgb(var(--grass-rgb) / <alpha-value>)',

        // Semantic action tokens
        primary: {
          DEFAULT: 'rgb(var(--color-primary-rgb) / <alpha-value>)',
          hover: 'rgb(var(--color-primary-hover-rgb) / <alpha-value>)',
          on: 'rgb(var(--color-on-primary-rgb) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--color-accent-rgb) / <alpha-value>)',
          hover: 'rgb(var(--color-accent-hover-rgb) / <alpha-value>)',
          on: 'rgb(var(--color-on-accent-rgb) / <alpha-value>)',
        },
        highlight: {
          DEFAULT: 'rgb(var(--color-highlight-rgb) / <alpha-value>)',
          on: 'rgb(var(--color-on-highlight-rgb) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--color-surface-rgb) / <alpha-value>)',
          tint: 'rgb(var(--color-surface-tint-rgb) / <alpha-value>)',
        },
        text: {
          DEFAULT: 'rgb(var(--color-text-rgb) / <alpha-value>)',
          muted: 'rgb(var(--color-text-muted-rgb) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'rgb(var(--color-border-rgb) / <alpha-value>)',
          field: 'rgb(var(--color-field-border-rgb) / <alpha-value>)',
        },

        // Navigation tokens
        nav: {
          deep: 'rgb(var(--nav-deep-rgb) / <alpha-value>)',
          rail: 'rgb(var(--nav-rail-rgb) / <alpha-value>)',
          surface: 'rgb(var(--nav-surface-rgb) / <alpha-value>)',
          hover: 'var(--nav-hover)',
          active: 'rgb(var(--nav-active-rgb) / <alpha-value>)',
          text: 'rgb(var(--nav-text-rgb) / <alpha-value>)',
          muted: 'rgb(var(--nav-muted-rgb) / <alpha-value>)',
          marker: 'var(--nav-active-marker)',
        },

        // Semantic status tokens (supporting fill, text, tint, and border)
        status: {
          success: 'rgb(var(--status-success-rgb) / <alpha-value>)',
          pending: 'rgb(var(--status-pending-rgb) / <alpha-value>)',
          warning: 'rgb(var(--status-warning-rgb) / <alpha-value>)',
          critical: 'rgb(var(--status-critical-rgb) / <alpha-value>)',
          info: 'rgb(var(--status-info-rgb) / <alpha-value>)',
          neutral: 'rgb(var(--status-neutral-rgb) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--status-success-rgb) / <alpha-value>)',
          on: 'rgb(var(--ink-rgb) / <alpha-value>)',
          text: 'rgb(var(--status-success-text-rgb) / <alpha-value>)',
          tint: 'rgb(var(--status-success-tint-rgb) / <alpha-value>)',
          border: 'var(--status-success-border)',
        },
        warning: {
          DEFAULT: 'rgb(var(--status-warning-rgb) / <alpha-value>)',
          on: 'rgb(var(--ink-rgb) / <alpha-value>)',
          text: 'rgb(var(--status-warning-text-rgb) / <alpha-value>)',
          tint: 'rgb(var(--status-warning-tint-rgb) / <alpha-value>)',
          border: 'var(--status-warning-border)',
        },
        danger: {
          DEFAULT: 'rgb(var(--status-critical-rgb) / <alpha-value>)',
          on: 'rgb(var(--color-on-primary-rgb) / <alpha-value>)',
          text: 'rgb(var(--status-error-text-rgb) / <alpha-value>)',
          tint: 'rgb(var(--status-error-tint-rgb) / <alpha-value>)',
          border: 'var(--status-error-border)',
        },
        critical: {
          DEFAULT: 'rgb(var(--status-critical-rgb) / <alpha-value>)',
          on: 'rgb(var(--color-on-primary-rgb) / <alpha-value>)',
          text: 'rgb(var(--status-error-text-rgb) / <alpha-value>)',
          tint: 'rgb(var(--status-error-tint-rgb) / <alpha-value>)',
          border: 'var(--status-error-border)',
        },
        pending: {
          DEFAULT: 'rgb(var(--status-pending-rgb) / <alpha-value>)',
          on: 'rgb(var(--color-on-primary-rgb) / <alpha-value>)',
          text: 'rgb(var(--status-pending-text-rgb) / <alpha-value>)',
          tint: 'rgb(var(--status-pending-tint-rgb) / <alpha-value>)',
          border: 'var(--status-pending-border)',
        },
        info: {
          DEFAULT: 'rgb(var(--status-info-rgb) / <alpha-value>)',
          on: 'rgb(var(--color-on-primary-rgb) / <alpha-value>)',
          text: 'rgb(var(--status-info-text-rgb) / <alpha-value>)',
          tint: 'rgb(var(--status-info-tint-rgb) / <alpha-value>)',
          border: 'var(--status-info-border)',
        },
        neutral: {
          DEFAULT: 'rgb(var(--status-neutral-rgb) / <alpha-value>)',
          on: 'rgb(var(--color-on-primary-rgb) / <alpha-value>)',
          text: 'rgb(var(--status-neutral-text-rgb) / <alpha-value>)',
          tint: 'rgb(var(--status-neutral-tint-rgb) / <alpha-value>)',
          border: 'var(--status-neutral-border)',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'glass': '0 8px 32px 0 rgba(20, 50, 59, 0.06)',
        'subtle': '0 1px 3px 0 rgba(20, 50, 59, 0.04), 0 1px 2px -1px rgba(20, 50, 59, 0.04)',
        'card': '0 4px 6px -1px rgba(20, 50, 59, 0.05), 0 2px 4px -2px rgba(20, 50, 59, 0.05)',
      },
      spacing: {
        '18': '4.5rem',
        '22': '5.5rem',
      },
      keyframes: {
        'modal-in': {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(8px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'modal-out': {
          '0%': { opacity: '1', transform: 'scale(1) translateY(0)' },
          '100%': { opacity: '0', transform: 'scale(0.98) translateY(4px)' },
        },
      },
      animation: {
        'modal-in': 'modal-in 180ms cubic-bezier(0.32, 0.72, 0, 1)',
        'modal-out': 'modal-out 140ms cubic-bezier(0.32, 0.72, 0, 1) forwards',
      },
    },
  },
  plugins: [tailwindcssAnimate],
};
