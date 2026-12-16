// An explicit browser target avoids bundlers falling through a null condition.
// There is deliberately no withBossSSR export for client code to import.
throw new Error('boss-css/ssr is server-only; import it only from your server rendering entry.')
export {}
