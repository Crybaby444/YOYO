'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { declutter, type PillGroup } from '@/lib/catalog/map-declutter';

/**
 * One spot of the map: the middle of a ~1 km cell (never an item's own point), its items' count and lowest
 * price a day, its pill and its spoken name.
 */
export type MapCell = {
  key: string;
  lat: number;
  lng: number;
  count: number;
  cents: number;
  label: string;
  name: string;
};

export type ResultsMapProps = {
  cells: MapCell[];
  /** The spots drawn filled: picked, or lit from the list. */
  active: readonly string[];
  /** The map region's name. */
  label: string;
  zoomLabels: { in: string; out: string };
  /** The pill and spoken name of several spots shown as one at this zoom (a click zooms in). */
  describeGroup(count: number, cents: number): { label: string; name: string };
  /** No flying, fading or zoom animations. */
  reducedMotion: boolean;
  /** The theme on screen: the tiles are toned to it (globals.css). */
  tone: 'light' | 'dark';
  /** The spots under the pointer or the focus (several for a merged pill), or none. */
  onHover(keys: string[] | null): void;
  onPick(key: string): void;
};

/**
 * The same tiles as the catalog's map had before #161: OpenStreetMap's standard tiles (a deployment may point
 * NEXT_PUBLIC_MAP_TILES_URL elsewhere). Toned to the theme in globals.css; the attribution always shows.
 */
const TILES = process.env.NEXT_PUBLIC_MAP_TILES_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const RIGA = { lat: 56.9496, lng: 24.1052 };
const MAX_ZOOM = 18;

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * The results' map, Leaflet on the client only (ResultsWithMap loads this file on demand). Each spot
 * is a hairline pill on the ground with its price, or "N things"; the active one is filled with the accent.
 * Pills never cover each other: at every zoom, spots whose pills would touch are drawn as one pill ("N things",
 * from the lowest price) that zooms in on them when picked (lib/catalog/map-declutter). A pill is a button for
 * the keyboard too (Enter or Space) and is named in full for a screen reader.
 */
export default function ResultsMap({
  cells,
  active,
  label,
  zoomLabels,
  describeGroup,
  reducedMotion,
  tone,
  onHover,
  onPick,
}: ResultsMapProps) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const drawn = useRef<{ keys: string[]; marker: L.Marker }[]>([]);
  const fitted = useRef('');
  /** A frame asked for while the map had no size yet (the phone's sheet opens after the map is made). */
  const pendingFit = useRef(false);
  const activeKeys = useRef(active);
  // The latest props the drawing reads, so the map need not be built again when only one of them changes.
  const latest = useRef({ onHover, onPick, describeGroup, cells, reducedMotion });
  useEffect(() => {
    latest.current = { onHover, onPick, describeGroup, cells, reducedMotion };
  }, [onHover, onPick, describeGroup, cells, reducedMotion]);

  /** Lights the pills that hold an active spot. */
  const paint = () => {
    for (const { keys, marker } of drawn.current) {
      const on = keys.some((key) => activeKeys.current.includes(key));
      marker.getElement()?.classList.toggle('is-active', on);
      marker.setZIndexOffset(on ? 1000 : 0);
    }
  };

  /** Draws the pills for the current zoom: measured, merged where they would touch, then placed. */
  const layout = () => {
    const created = map.current;
    const group = layer.current;
    const host = element.current;
    if (!created || !group || !host) return;
    const { cells: all, describeGroup: describe } = latest.current;
    const byKey = new Map(all.map((cell) => [cell.key, cell]));
    // A pill's real size: its label set in the pill's own style, off screen.
    const probe = document.createElement('span');
    probe.className = 'yoyo-map-pin';
    probe.style.cssText = 'position:absolute;visibility:hidden;transform:none;left:-9999px;top:0';
    host.appendChild(probe);
    const sizes = new Map<string, { width: number; height: number }>();
    const measure = (text: string) => {
      let size = sizes.get(text);
      if (!size) {
        probe.textContent = text;
        size = { width: probe.offsetWidth, height: probe.offsetHeight };
        sizes.set(text, size);
      }
      return size;
    };
    const labelOf = (pill: PillGroup) =>
      pill.keys.length === 1 ? byKey.get(pill.keys[0]!)!.label : describe(pill.count, pill.cents).label;
    const groups = declutter(
      all.map((cell) => {
        const point = created.latLngToLayerPoint([cell.lat, cell.lng]);
        return { key: cell.key, x: point.x, y: point.y, count: cell.count, cents: cell.cents };
      }),
      (pill) => measure(labelOf(pill)),
    );
    probe.remove();

    group.clearLayers();
    drawn.current = groups.map((pill) => {
      const single = pill.keys.length === 1 ? byKey.get(pill.keys[0]!)! : null;
      const text = single ? single.label : labelOf(pill);
      const name = single ? single.name : describe(pill.count, pill.cents).name;
      const marker = L.marker(created.layerPointToLatLng([pill.x, pill.y]), {
        icon: L.divIcon({
          html: `<span class="yoyo-map-pin">${escapeHtml(text)}</span>`,
          className: 'yoyo-map-pin-wrap',
          iconSize: undefined,
        }),
        keyboard: true,
        title: name,
      });
      const choose = () => {
        if (single) {
          latest.current.onPick(single.key);
          return;
        }
        // Several spots in one pill: come closer until they stand apart.
        const bounds = L.latLngBounds(
          pill.keys.map((key) => [byKey.get(key)!.lat, byKey.get(key)!.lng] as [number, number]),
        );
        const zoom = Math.min(
          MAX_ZOOM,
          Math.max(created.getBoundsZoom(bounds.pad(0.6)), created.getZoom() + 1),
        );
        created.setView(bounds.getCenter(), zoom, { animate: !latest.current.reducedMotion });
      };
      marker.on('mouseover', () => latest.current.onHover(pill.keys));
      marker.on('mouseout', () => latest.current.onHover(null));
      marker.on('click', choose);
      marker.addTo(group);
      const icon = marker.getElement();
      if (icon) {
        icon.setAttribute('aria-label', name);
        icon.dataset['cells'] = pill.keys.join(' ');
        icon.addEventListener('focus', () => latest.current.onHover(pill.keys));
        icon.addEventListener('blur', () => latest.current.onHover(null));
        icon.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          choose();
        });
      }
      return { keys: pill.keys, marker };
    });
    paint();
  };

  /** Frames all the spots (no animation: it is the first view of a search), then lays the pills out. */
  const frame = () => {
    const created = map.current;
    const host = element.current;
    const all = latest.current.cells;
    if (!created || !host) return;
    if (host.clientWidth === 0 || host.clientHeight === 0) {
      pendingFit.current = true;
      return;
    }
    pendingFit.current = false;
    if (all.length > 0)
      created.fitBounds(
        L.latLngBounds(all.map((cell) => [cell.lat, cell.lng] as [number, number])).pad(0.15),
        { maxZoom: 14, animate: false },
      );
    layout();
  };

  // The map itself, once.
  useEffect(() => {
    const host = element.current!;
    const created = L.map(host, {
      center: RIGA,
      zoom: 12,
      zoomControl: false,
      zoomAnimation: !reducedMotion,
      fadeAnimation: !reducedMotion,
      markerZoomAnimation: !reducedMotion,
    });
    L.control
      .zoom({ position: 'bottomleft', zoomInTitle: zoomLabels.in, zoomOutTitle: zoomLabels.out })
      .addTo(created);
    L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: MAX_ZOOM }).addTo(created);
    created.attributionControl.setPrefix(false);
    layer.current = L.layerGroup().addTo(created);
    map.current = created;
    // Pills are laid out again whenever the zoom (and so their distance on screen) changes.
    created.on('zoomend', layout);
    // The column's height follows the header (it hides on the way down): the map must know its new size.
    const observer = new ResizeObserver(() => {
      created.invalidateSize({ animate: false });
      if (pendingFit.current && host.clientWidth > 0 && host.clientHeight > 0) frame();
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      created.remove();
      map.current = null;
      layer.current = null;
      drawn.current = [];
      fitted.current = '';
      pendingFit.current = false;
    };
    // Built once; the labels and motion setting of the first render are kept for its life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The spots, whenever the search changes: framed when the set of spots is new, else laid out again.
  useEffect(() => {
    const shape = cells.map((cell) => cell.key).join('|');
    if (cells.length > 0 && shape !== fitted.current) {
      fitted.current = shape;
      frame();
    } else layout();
    // frame and layout read the latest props through a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells]);

  // The lit spots.
  useEffect(() => {
    activeKeys.current = active;
    paint();
  }, [active]);

  return (
    <div
      ref={element}
      role="region"
      aria-label={label}
      data-results-map-canvas=""
      data-map-tone={tone}
      className="bg-canvas relative z-0 size-full"
    />
  );
}
