import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export { cleanVideoTitle } from "./formatDate"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
