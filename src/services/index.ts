export { isSupabaseConfigured, getSupabaseClient } from '@/services/supabaseClient';
export { isBackendApiConfigured, ApiRepository } from '@/services/apiRepository';
export type { AuthSession, TradingRepository } from '@/services/repository';
export { IndexedDbRepository } from '@/services/indexedDbRepository';
export { SupabaseRepository } from '@/services/supabaseRepository';
export {
  buildDefaultProfile,
  buildDefaultAccount,
  buildDefaultInstruments,
  buildDefaultStrategies,
} from '@/services/defaults';
export { ensureDemoWorkspaceSeeded } from '@/services/demoSeed';
