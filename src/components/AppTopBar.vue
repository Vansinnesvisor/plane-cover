<template>
  <div ref="menuBarRef" class="menu-bar">
    <!-- Файл -->
    <div
      ref="fileItemRef"
      class="menu-item"
      :class="{ active: openMenu === 'file' }"
      @click="toggleMenu('file')"
      @mouseenter="openMenu && hoverMenu('file')"
    >
      <span class="menu-text">Файл</span>
    </div>

    <div
      v-if="openMenu === 'file'"
      class="dropdown"
      :style="dropdownStyle('file')"
      @mouseleave="closeSubmenu"
    >
      <div
        class="dropdown-item submenu"
        :class="{ active: openSubmenu === 'create' }"
        @mouseenter="hoverSubmenu('create')"
        @mouseleave="closeSubmenu"
      >
        <div class="create-row">
          <span class="dropdown-text">Создать</span>
          <span class="arrow">▸</span>
        </div>
        <div
          v-if="openSubmenu === 'create'"
          class="submenu-panel"
          @mouseenter="hoverSubmenu('create')"
          @mouseleave="closeSubmenu"
        >
          <div
            class="dropdown-item"
            @click.stop="
              emit('generate-plan');
              closeAllMenus();
            "
          >
            Сгенерировать план
          </div>
          <div
            class="dropdown-item"
            @click.stop="
              emit('generate-martemianovo');
              closeAllMenus();
            "
          >
            Мартемьяново
          </div>
        </div>
      </div>
      <div
        class="dropdown-item"
        @click.stop="
          loadImage();
          closeAllMenus();
        "
      >
        Открыть
      </div>
      <div
        class="dropdown-item"
        @click.stop="
          emit('save-plan');
          closeAllMenus();
        "
      >
        Сохранить
      </div>
      <div
        class="dropdown-item"
        @click.stop="
          emit('exit');
          closeAllMenus();
        "
      >
        Выход
      </div>
    </div>

    <!-- Действия -->
    <div
      ref="actionsItemRef"
      class="menu-item"
      :class="{ active: openMenu === 'actions' }"
      @click="toggleMenu('actions')"
      @mouseenter="openMenu && hoverMenu('actions')"
    >
      <span class="menu-text">Действия</span>
    </div>

    <div v-if="openMenu === 'actions'" class="dropdown" :style="dropdownStyle('actions')">
      <div
        class="dropdown-item"
        @click.stop="
          emit('clear-area');
          closeAllMenus();
        "
      >
        Очистить
      </div>
      <div
        class="dropdown-item"
        @click.stop="
          emit('build-grid');
          closeAllMenus();
        "
      >
        Построение сетки
      </div>
      <div
        class="dropdown-item"
        @click.stop="
          emit('run-std');
          closeAllMenus();
        "
      >
        Покрытие области
      </div>
    </div>

    <!-- Вид -->
    <div
      ref="viewItemRef"
      class="menu-item"
      :class="{ active: openMenu === 'view' }"
      @click="toggleMenu('view')"
      @mouseenter="openMenu && hoverMenu('view')"
    >
      <span class="menu-text">Вид</span>
    </div>

    <div v-if="openMenu === 'view'" class="dropdown view-dropdown" :style="dropdownStyle('view')">
      <div
        class="dropdown-item check-item"
        :class="{ checked: props.showGrid }"
        @click.stop="
          emit('toggle-grid', !props.showGrid);
          closeAllMenus();
        "
      >
        <span class="check-mark">{{ props.showGrid ? '✓' : '' }}</span>
        <span class="dropdown-text">Отображать сетку</span>
      </div>
      <div
        class="dropdown-item check-item"
        :class="{ checked: props.showResults }"
        @click.stop="
          emit('toggle-results', !props.showResults);
          closeAllMenus();
        "
      >
        <span class="check-mark">{{ props.showResults ? '✓' : '' }}</span>
        <span class="dropdown-text">Результаты</span>
      </div>
      <div
        class="dropdown-item check-item"
        :class="{ checked: props.showSettings }"
        @click.stop="
          emit('toggle-settings', !props.showSettings);
          closeAllMenus();
        "
      >
        <span class="check-mark">{{ props.showSettings ? '✓' : '' }}</span>
        <span class="dropdown-text">Настройки</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, defineEmits, defineProps, type Ref } from 'vue';

const props = defineProps<{
  showGrid: boolean;
  showResults: boolean;
  showSettings: boolean;
}>();

const emit = defineEmits([
  'generate-plan',
  'generate-martemianovo',
  'open-file',
  'save-plan',
  'exit',
  'clear-area',
  'build-grid',
  'run-std',
  'toggle-grid',
  'toggle-results',
  'toggle-settings',
]);

const menuBarRef = ref<HTMLElement | null>(null);
const fileItemRef = ref<HTMLElement | null>(null);
const actionsItemRef = ref<HTMLElement | null>(null);
const viewItemRef = ref<HTMLElement | null>(null);

const openMenu = ref<string | null>(null);
const openSubmenu = ref<string | null>(null);

const toggleMenu = (name: string): void => {
  if (openMenu.value === name) {
    closeAllMenus();
  } else {
    openMenu.value = name;
    openSubmenu.value = null;
  }
};

const closeAllMenus = (): void => {
  openMenu.value = null;
  openSubmenu.value = null;
};

const hoverMenu = (name: string): void => {
  if (openMenu.value && openMenu.value !== name) {
    openMenu.value = name;
    openSubmenu.value = null;
  }
};

const hoverSubmenu = (name: string): void => {
  openSubmenu.value = name;
};

const closeSubmenu = (): void => {
  openSubmenu.value = null;
};

const loadImage = (): void => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.png,.bmp';
  input.onchange = async (e: Event): Promise<void> => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    emit('open-file', file);
  };
  input.click();
};

type MenuName = 'file' | 'actions' | 'view';

const dropdownStyle = (name: MenuName): { left: string; top: string } => {
  const refMap: Record<MenuName, Ref<HTMLElement | null>> = {
    file: fileItemRef,
    actions: actionsItemRef,
    view: viewItemRef,
  };
  const el = refMap[name]?.value;
  const bar = menuBarRef.value;
  if (!el || !bar) return { left: '0px', top: '28px' };
  const rect = el.getBoundingClientRect();
  const barRect = bar.getBoundingClientRect();
  return {
    left: `${rect.left - barRect.left}px`,
    top: `${rect.bottom - barRect.top}px`,
  };
};

const handleDocumentClick = (e: MouseEvent): void => {
  if (!(e.target as Element)?.closest('.menu-bar')) {
    closeAllMenus();
  }
};

const handleKeyDown = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') {
    closeAllMenus();
  }
};

onMounted((): void => {
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleKeyDown);
});

onUnmounted((): void => {
  document.removeEventListener('click', handleDocumentClick);
  document.removeEventListener('keydown', handleKeyDown);
});
</script>

<style scoped>
.menu-bar {
  display: flex;
  height: 28px;
  background: #f0f0f0;
  border-bottom: 1px solid #d0d0d0;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  font-size: 13px;
  color: #000;
  user-select: none;
  align-items: center;
  padding: 0 4px;
  position: relative;
}

.menu-item {
  display: flex;
  align-items: center;
  padding: 0 8px;
  height: 28px;
  cursor: default;
  position: relative;
  box-sizing: border-box;
  border: 1px solid transparent;
}

.menu-item.active {
  background: #cce8ff;
  color: #111827;
  border: 1px solid #99d1ff;
  border-radius: 2px;
}

.menu-text {
  line-height: 26px;
}

.dropdown {
  position: absolute;
  background: #f2f2f2;
  border: 1px solid #cccccc;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
  z-index: 1000;
  min-width: 150px;
  margin-top: 0;
}

.dropdown-item {
  padding: 3px 24px 3px 8px;
  cursor: default;
  white-space: nowrap;
  color: #000;
  font-size: 13px;
  line-height: 20px;
  box-sizing: border-box;
  border: 1px solid transparent;
}

.dropdown-item:hover {
  background: #cce8ff;
  border: 1px solid #99d1ff;
}

.dropdown-item.active {
  background: #cce8ff;
  border: 1px solid #99d1ff;
}

.dropdown-item.submenu {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 3px 24px 3px 8px;
  width: 100%;
  box-sizing: border-box;
}

.create-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.create-row .arrow {
  font-size: 10px;
  line-height: 1;
}

.submenu-panel {
  position: absolute;
  left: 100%;
  top: -1px;
  background: #f2f2f2;
  border: 1px solid #cccccc;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
  z-index: 1001;
  min-width: 150px;
}

.view-dropdown .dropdown-item {
  padding-left: 34px;
  position: relative;
}

.view-dropdown .check-mark {
  position: absolute;
  left: 8px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: #000;
}

.view-dropdown .check-item {
  cursor: pointer;
}
</style>
