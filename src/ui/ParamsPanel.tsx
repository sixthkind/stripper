import { useStore } from '../state/store';
import type { CutPlan } from '../core/types';
import { fmtLen, NumberField, Segmented, Select } from './fields';
import { KeyframeEditor } from './KeyframeEditor';
import { PresetFields } from './PresetFields';
import { PaintPanel } from './PaintPanel';
import { BackplatePanel } from './BackplatePanel';
import { MountingPanel } from './MountingPanel';
import { HeightmapInput } from './PatternSection';
import { Section, Sub, TabbedPanel } from './Section';
import type { Assembly } from '../core/assembly';
import type { PlateBox } from '../core/backplate';

export function ParamsPanel({ plan, plate, assembly }: { plan: CutPlan; plate: PlateBox | null; assembly: Assembly }) {
  const s = useStore();
  const d = s.design;
  const u = d.units;
  const L = plan.layout;
  const hm = d.pattern.heightmap;

  return (
    <TabbedPanel>
      <Section title="Size">
        <Segmented
          value={d.dimMode}
          onChange={(dimMode) => s.update({ dimMode })}
          options={[
            { value: 'sheet', label: 'From sheet' },
            { value: 'finished', label: 'From finished piece' },
          ]}
        />
        {d.dimMode === 'sheet' ? (
          <>
            <NumberField label="Sheet width (across strips)" value={d.sheet.width} min={1} length units={u} onChange={(width) => s.updateSheet({ width })} />
            <NumberField label="Sheet length (strip length)" value={d.sheet.length} min={1} length units={u} onChange={(length) => s.updateSheet({ length })} />
          </>
        ) : (
          <>
            <NumberField label="Finished width" value={d.finished.width} min={1} length units={u} onChange={(width) => s.updateFinished({ width })} />
            <NumberField label="Finished height" value={d.finished.height} min={1} length units={u} onChange={(height) => s.updateFinished({ height })} />
          </>
        )}
        <NumberField label="Plywood thickness" value={d.sheet.thickness} min={0.5} step={0.5} length units={u} onChange={(thickness) => s.updateSheet({ thickness })} />

        <dl className="derived">
          <dt>Strips</dt>
          <dd>{L.stripCount}</dd>
          <dt>Finished size</dt>
          <dd>
            {fmtLen(L.finishedWidth, u)} × {fmtLen(L.finishedHeight, u)}
          </dd>
          <dt>{d.dimMode === 'finished' ? 'Sheet needed' : 'Sheet used'}</dt>
          <dd>
            {fmtLen(L.requiredSheetWidth, u)} × {fmtLen(L.sheetLength, u)}
          </dd>
          {d.dimMode === 'sheet' && (
            <>
              <dt>Offcut</dt>
              <dd>{fmtLen(Math.max(0, L.sheetWidth - L.requiredSheetWidth), u)}</dd>
            </>
          )}
        </dl>

        <h3 className="panel-heading">Cutting</h3>
        <NumberField label="Saw kerf" value={d.kerf} min={0} step={0.1} length units={u} onChange={(kerf) => s.update({ kerf })} hint="Material removed by each cut" />
        <NumberField label="Min cut radius" value={d.minRadius} min={0} step={1} length units={u} onChange={(minRadius) => s.update({ minRadius })} hint="Tightest curve your saw can follow" />
        <NumberField label="Min strip width" value={d.minStripWidth} min={0} step={0.5} length units={u} onChange={(minStripWidth) => s.update({ minStripWidth })} hint="Narrowest strip you can cut and handle safely" />
        <Sub title="Display">
          <NumberField label="Plies (render)" value={d.plies} min={1} max={25} step={1} onChange={(plies) => s.update({ plies: Math.round(plies) })} />
          <NumberField label="Curve samples" value={d.samples} min={16} max={600} step={1} onChange={(samples) => s.update({ samples: Math.round(samples) })} />
        </Sub>
      </Section>

      <Section title="Pattern">
        <Segmented
          value={d.pattern.kind}
          onChange={(kind) => {
            s.updatePattern({ kind });
            // An image's relief is each strip's width, which only reads correctly with a flat back.
            if (kind === 'heightmap' && d.alignment === 'sheet') s.update({ alignment: 'back' });
          }}
          options={[
            { value: 'preset', label: 'Presets' },
            { value: 'keyframes', label: 'Hand-drawn' },
            { value: 'heightmap', label: 'Image' },
          ]}
        />
        {d.pattern.kind === 'preset' && <PresetFields pattern={d.pattern} onPattern={s.updatePattern} onParams={s.updateParams} />}
        {d.pattern.kind === 'keyframes' && (
          <KeyframeEditor
            keys={d.pattern.keys}
            smooth={d.pattern.keySmooth}
            stripCount={L.stripCount}
            selected={s.selectedKey}
            onSelect={s.setSelectedKey}
            onChange={(keys) => s.updatePattern({ keys })}
            onSmooth={(keySmooth) => s.updatePattern({ keySmooth })}
          />
        )}
        {d.pattern.kind === 'heightmap' && (
          <HeightmapInput
            pattern={d.pattern}
            onPattern={s.updatePattern}
            hint={{
              text: "Brightness sets each strip's width: white sticks out furthest.",
              title: 'Use "Flat back" alignment to see it as intended. Amplitude sets how much deeper white is than mid-grey.',
            }}
          >
            {hm &&
              (() => {
                const imgH = L.finishedWidth * (hm.h / Math.max(1, hm.w));
                const fit =
                  Math.abs(imgH - L.finishedHeight) < 1
                    ? 'fits exactly'
                    : imgH < L.finishedHeight
                      ? 'centred; edge rows continue to the strip ends'
                      : 'centred; top and bottom cropped';
                return (
                  <p className="hint">
                    Image covers {fmtLen(L.finishedWidth, u)} × {fmtLen(imgH, u)} ({fit}).
                  </p>
                );
              })()}
          </HeightmapInput>
        )}
      </Section>

      <Section title="Shape">
        <NumberField label="Strip width / depth (mean)" value={d.pitch} min={2} max={200} step={0.5} slider length units={u} onChange={(pitch) => s.update({ pitch })} hint="Average strip width on the sheet, which becomes the average depth of the finished piece" />
        <NumberField label="Amplitude" value={d.amplitude} min={0} max={Math.max(10, d.pitch)} step={0.5} slider length units={u} onChange={(amplitude) => s.update({ amplitude })} hint="How far each cut swings from straight. Larger = deeper relief." />
        <NumberField
          label="Gap between strips"
          value={d.gap}
          min={0}
          max={Math.max(10, d.sheet.thickness * 3)}
          step={0.5}
          slider
          length
          units={u}
          onChange={(gap) => s.update({ gap })}
          hint="Space between strips in the finished piece (use spacers). The pattern stays in place; gaps just leave out slices of it."
        />
        <Select
          label="Depth alignment"
          value={d.alignment}
          onChange={(alignment) => s.update({ alignment })}
          options={[
            { value: 'back', label: 'Flat back (wall mount)' },
            { value: 'front', label: 'Flat front' },
            { value: 'center', label: 'Centred' },
            { value: 'sheet', label: 'Follow cut pattern' },
          ]}
        />
        {d.alignment !== 'sheet' ? (
          <p className="hint" title="The template uses more sheet, because the strips no longer share cuts.">
            Each strip is cut on its own, with a straight {d.alignment === 'center' ? 'centre line' : d.alignment === 'back' ? 'back edge' : 'front edge'}.
          </p>
        ) : (
          <label className="check" title="Tilt each strip slightly into the pose it settles in when laid back-down on a flat board: two contact points with its weight balanced between them. The whole back then sits on one plane, ready to mount on a board.">
            <input type="checkbox" checked={d.restOnBack} onChange={(e) => s.update({ restOnBack: e.target.checked })} />
            Rest on back (flat for board mounting)
          </label>
        )}
        <label className="check">
          <input type="checkbox" checked={d.straightEdges} onChange={(e) => s.update({ straightEdges: e.target.checked })} />
          Keep outer sheet edges straight
        </label>
      </Section>

      <Section title="Finish">
        <PaintPanel stripCount={L.stripCount} />
      </Section>

      <Section title="Mounts">
        <MountingPanel assembly={assembly} />
        <BackplatePanel plate={plate} />
      </Section>
    </TabbedPanel>
  );
}
