/// <reference types="cypress" />

/**
 * Waits until no animation or transition runs on the elements matching `selector`, inside them, or
 * on their ancestors: the resting state. Use it before a check that reads the page at one instant
 * and does not retry, such as an axe scan or a measurement taken right after `cy.viewport()`.
 * During a fade or a slide such a check sees a state between two layouts, a different one on each
 * run and on each machine. The default, `body`, waits for the whole page.
 *
 * Animations that never end (spinners) are ignored: they have no resting state to wait for.
 * Fails after the default command timeout with the animations that are still running.
 */
export function waitForAnimations(selector = 'body'): void {
  cy.get(selector).should(($roots) => {
    const roots = $roots.toArray();
    const running = roots[0].ownerDocument.getAnimations().flatMap((animation) => {
      // No `instanceof`: the animations belong to the application's window, not to the spec's.
      const effect = animation.effect as KeyframeEffect | null;
      const target = effect?.target;

      if (
        !effect ||
        !target ||
        animation.playState !== 'running' ||
        effect.getComputedTiming().endTime === Infinity ||
        !roots.some((root) => root.contains(target) || target.contains(root))
      ) {
        return [];
      }

      const name =
        (animation as Partial<CSSTransition>).transitionProperty ??
        (animation as Partial<CSSAnimation>).animationName ??
        'animation';

      return [
        `${name} on <${target.tagName.toLowerCase()} class="${target.getAttribute('class') ?? ''}">`,
      ];
    });

    expect(running, 'animations and transitions still running').to.deep.equal([]);
  });
}
