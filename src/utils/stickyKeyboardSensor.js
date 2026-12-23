import { KeyboardSensor } from '@dnd-kit/core';

// dnd-kit's KeyboardSensor scrolls the nearest scrollable ancestor instead of
// moving the item whenever the target lies in the far half of that ancestor.
// The builder canvas sits in a position: sticky panel, so scrolling the page
// container never brings the target closer and the arrow keys did nothing
// once the page was scrolled. While the canvas is sticky, only let the sensor
// scroll containers inside the sticky panel, so the arrow keys always move
// the item.
export class StickyKeyboardSensor extends KeyboardSensor {
  handleKeyDown(event) {
    const ctx = this.props.context.current;
    const node = ctx.activeNode || ctx.draggableNodes?.get(this.props.active)?.node?.current;
    const sticky = node?.closest?.('.tb-preview-panel');
    if (!sticky || getComputedStyle(sticky).position !== 'sticky' || !Array.isArray(ctx.scrollableAncestors)) {
      super.handleKeyDown(event);
      return;
    }
    const saved = ctx.scrollableAncestors;
    ctx.scrollableAncestors = saved.filter((el) => el instanceof Node && sticky.contains(el));
    try {
      super.handleKeyDown(event);
    } finally {
      ctx.scrollableAncestors = saved;
    }
  }
}
