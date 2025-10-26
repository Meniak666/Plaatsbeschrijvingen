import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { ReportDataTemplateBlock } from '@shared/schema';

interface BuilderState {
  blocks: ReportDataTemplateBlock[];
  selectedBlockId: string | null;
  currentTemplateId: string | null;
  
  // Actions
  initializeBlocks: (templateId: string, blocks: ReportDataTemplateBlock[]) => void;
  updateBlockSettings: (blockId: string, settings: any) => void;
  deleteBlock: (blockId: string) => void;
  reorderBlocks: (blockId: string, direction: 'up' | 'down') => void;
  updateBlockOrders: (reorderedBlocks: Array<{ id: string; orderIndex: number }>) => void;
  setSelectedBlock: (blockId: string | null) => void;
  addBlock: (block: ReportDataTemplateBlock) => void;
  resetStore: () => void;
  
  // Selectors
  getSortedBlocks: () => ReportDataTemplateBlock[];
  getSelectedBlock: () => ReportDataTemplateBlock | null;
}

export const useReportDataTemplateBuilderStore = create<BuilderState>()(
  immer((set, get) => ({
    blocks: [],
    selectedBlockId: null,
    currentTemplateId: null,

    // Initialize with deep clone to break React Query references
    // Reinitialize if template changes OR if this is the first load
    initializeBlocks: (templateId, blocks) => set((state) => {
      const templateChanged = state.currentTemplateId !== templateId;
      const isFirstLoad = state.currentTemplateId === null;
      
      if (templateChanged || isFirstLoad) {
        state.blocks = structuredClone(blocks);
        state.currentTemplateId = templateId;
        
        // Reset selection only when switching to a different template
        if (templateChanged && !isFirstLoad) {
          state.selectedBlockId = null;
        }
      }
      // Note: We don't update if same template is loaded again to preserve
      // optimistic UI updates. Error handlers should explicitly reset state
      // before refetching if needed.
    }),

    // Update block settings (instant preview update)
    updateBlockSettings: (blockId, settings) => set((state) => {
      const block = state.blocks.find(b => b.id === blockId);
      if (block) {
        block.settings = settings;
      }
    }),

    // Delete block (instant UI update)
    deleteBlock: (blockId) => set((state) => {
      state.blocks = state.blocks.filter(b => b.id !== blockId);
      if (state.selectedBlockId === blockId) {
        state.selectedBlockId = null;
      }
    }),

    // Reorder blocks (instant list update)
    reorderBlocks: (blockId, direction) => set((state) => {
      const index = state.blocks.findIndex(b => b.id === blockId);
      if (index === -1) return;
      
      if (direction === 'up' && index > 0) {
        const temp = state.blocks[index].orderIndex;
        state.blocks[index].orderIndex = state.blocks[index - 1].orderIndex;
        state.blocks[index - 1].orderIndex = temp;
        
        // Swap in array
        [state.blocks[index], state.blocks[index - 1]] = [state.blocks[index - 1], state.blocks[index]];
      } else if (direction === 'down' && index < state.blocks.length - 1) {
        const temp = state.blocks[index].orderIndex;
        state.blocks[index].orderIndex = state.blocks[index + 1].orderIndex;
        state.blocks[index + 1].orderIndex = temp;
        
        // Swap in array
        [state.blocks[index], state.blocks[index + 1]] = [state.blocks[index + 1], state.blocks[index]];
      }
    }),

    // Update multiple block order indices at once (for bulk reordering)
    updateBlockOrders: (reorderedBlocks) => set((state) => {
      reorderedBlocks.forEach(({ id, orderIndex }) => {
        const block = state.blocks.find(b => b.id === id);
        if (block) {
          block.orderIndex = orderIndex;
        }
      });
    }),

    setSelectedBlock: (blockId) => set((state) => {
      state.selectedBlockId = blockId;
    }),

    addBlock: (block) => set((state) => {
      // Backend already validates templateId, so just add the block
      // The store is properly isolated by template via initializeBlocks()
      state.blocks.push(structuredClone(block));
    }),

    // Reset store to initial state
    resetStore: () => set((state) => {
      state.blocks = [];
      state.selectedBlockId = null;
      state.currentTemplateId = null;
    }),

    // Selectors
    getSortedBlocks: () => {
      return [...get().blocks].sort((a, b) => a.orderIndex - b.orderIndex);
    },

    getSelectedBlock: () => {
      const { blocks, selectedBlockId } = get();
      if (!selectedBlockId) return null;
      return blocks.find(b => b.id === selectedBlockId) || null;
    },
  }))
);
