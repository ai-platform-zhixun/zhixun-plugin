import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentPropsWithoutRef } from 'react'

// The workbench uses the native-button variant of shadcn/ui. Its Tailwind utilities
// are scoped to the plugin, so the host's reset and theme stay intact.
const buttonVariants = cva('inline-flex items-center justify-center gap-[8px] rounded-[8px]', {
  variants: {
    variant: { default: 'hp-primary', ghost: 'hp-ghost', outline: 'hp-outline' },
  },
  defaultVariants: { variant: 'default' },
})

export function Button({ className, variant, ...props }: ComponentPropsWithoutRef<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type="button" data-slot="button" className={buttonVariants({variant, className})} {...props} />
}

export function Card({ className = '', ...props }: ComponentPropsWithoutRef<'section'>) {
  return <section data-slot="card" className={'relative flex flex-col rounded-[14px] hp-card ' + className} {...props} />
}
