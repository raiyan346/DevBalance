import rig from '../../../../assets/mascot/guardian.svg?raw';
export function CharacterSprite() {
  // Only the bundled, authored SVG is inserted, never user content.
  return <div aria-hidden className="guardian" dangerouslySetInnerHTML={{ __html: rig }} />;
}
