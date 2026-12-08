import { engineEventBus } from '@/engine/core/EventBus';
import { setMockIdGenerator } from '@/utils/idUtils';

/** Reset the singletons shared by headless multi-week simulation specs. */
export function resetSeededSimHarness() {
  let n = 0;
  setMockIdGenerator(() => `id_${++n}`);
  engineEventBus.clear();
}
