import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, GraphChart, HeatmapChart, LineChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import type { EChartsCoreOption } from 'echarts/core'
import type { Palette } from '../ui/theme'
import { usePalette } from '../ui/ThemeProvider'

echarts.use([BarChart, LineChart, HeatmapChart, GraphChart, GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, DataZoomComponent, MarkLineComponent, SVGRenderer])

/** Recessive axes in the theme's ink tokens. */
export function axisStyle(p: Palette) {
  return {
    axisLine: { lineStyle: { color: p.line } },
    axisTick: { show: false },
    axisLabel: { color: p.ink3, fontSize: 12 },
    splitLine: { lineStyle: { color: p.line, type: 'dashed' as const } },
  }
}

function base(p: Palette) {
  return {
    textStyle: { fontFamily: 'Mukta Vaani, system-ui, sans-serif', color: p.ink2 },
    legend: { textStyle: { color: p.ink2 } },
    tooltip: {
      // Keep tooltips inside the chart on small screens.
      confine: true,
      backgroundColor: p.name === 'dark' ? '#eceef8' : '#161a33',
      borderWidth: 0,
      padding: [8, 12],
      textStyle: { color: p.name === 'dark' ? '#161a33' : '#fff', fontSize: 13 },
      extraCssText: 'border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);',
    },
    animationDuration: 700,
    animationEasing: 'cubicOut',
  }
}

export interface EChartHandle {
  chart: echarts.ECharts | null
}

export function EChart({
  option,
  height = 280,
  label,
  onReady,
}: {
  option: EChartsCoreOption
  /** Pixels, or any CSS length such as '100%' to fill a sized parent. */
  height?: number | string
  label: string
  onReady?: (chart: echarts.ECharts) => void
}) {
  const el = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)
  const p = usePalette()

  useEffect(() => {
    if (!el.current) return
    chart.current = echarts.init(el.current, undefined, { renderer: 'svg' })
    onReady?.(chart.current)
    const ro = new ResizeObserver(() => chart.current?.resize())
    ro.observe(el.current)
    return () => {
      ro.disconnect()
      chart.current?.dispose()
      chart.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const b = base(p)
    const o = option as Record<string, unknown>
    // Shallow-merge the theme defaults under each top-level option the chart sets.
    const merged: Record<string, unknown> = { ...b, ...o }
    // Only charts that ask for a legend get one; a bare legend default would draw one everywhere.
    if (!o.legend) delete merged.legend
    for (const k of ['tooltip', 'legend', 'textStyle'] as const) {
      if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) merged[k] = { ...(b as unknown as Record<string, object>)[k], ...(o[k] as object) }
    }
    chart.current?.setOption(merged, true)
  }, [option, p])

  // contain: inline-size stops the drawn SVG from feeding back into its parent's width;
  // without it, a chart in an auto-sized grid column could grow on every resize.
  return <div ref={el} role="img" aria-label={label} style={{ height, width: '100%', minWidth: 0, contain: 'inline-size' }} />
}
