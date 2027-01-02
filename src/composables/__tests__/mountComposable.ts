/**
 * Монтирует composable в контексте активного компонента Vue,
 * чтобы lifecycle-хуки (onUnmounted, onMounted и т.д.) работали без предупреждений.
 *
 * Использование:
 *   const { result: ops, unmount } = mountComposable(() => usePlanOperations(state));
 *   // ... тесты с ops ...
 *   unmount();
 */
import { createApp, h } from 'vue';

export function mountComposable<T>(composableFn: () => T): { result: T; unmount: () => void } {
  let result!: T;
  const app = createApp({
    setup() {
      result = composableFn();
      return {};
    },
    render() {
      return h('div');
    },
  });
  const root = document.createElement('div');
  document.body.appendChild(root);
  app.mount(root);
  return {
    result: result as T,
    unmount: () => {
      app.unmount();
      document.body.removeChild(root);
    },
  };
}
