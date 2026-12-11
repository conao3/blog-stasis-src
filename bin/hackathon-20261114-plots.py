import datetime as dt
import json
import pathlib
import re
import sys
from zoneinfo import ZoneInfo

import matplotlib

matplotlib.use('Agg')
import matplotlib.dates as mdates
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Patch

W = 1100
SANS = "system-ui, 'Hiragino Sans', 'Noto Sans JP', sans-serif"


def main():
    data_path, prefix = pathlib.Path(sys.argv[1]), sys.argv[2]
    data = json.loads(data_path.read_text())
    tz = ZoneInfo(data['timezone'])

    def stamp(s):
        return dt.datetime.fromisoformat(s.replace('Z', '+00:00')).astimezone(tz)

    start = stamp('2026-11-14T14:20:00Z')
    end = stamp(data['until'])
    rows = data['rows']
    palette = ['#1768ac', '#bb4430', '#2b7a4b', '#7d5796', '#b07c12']
    plt.rcParams.update({'font.size': 20, 'axes.titlesize': 20, 'xtick.labelsize': 20, 'ytick.labelsize': 20,
                         'legend.fontsize': 20, 'axes.labelsize': 20, 'svg.fonttype': 'none',
                         'axes.spines.top': False, 'axes.spines.right': False, 'figure.facecolor': 'white',
                         'axes.labelcolor': '#333333', 'text.color': '#222222'})

    def color_of(label):
        return palette[0 if label == 'Main' else 1 if label == 'Meta' else 2]

    def figure(h):
        return plt.figure(figsize=(W / 72, h / 72))

    def px(fig, x, y):
        w, h = fig.get_size_inches() * 72
        return x / w, 1 - y / h

    def save(fig, suffix):
        path = f'{prefix}-{suffix}.svg'
        fig.savefig(path, metadata={'Date': None})
        plt.close(fig)
        s = pathlib.Path(path).read_text()
        s = re.sub(r'width="([0-9.]+)pt" height="([0-9.]+)pt"',
                   lambda m: f'width="{round(float(m[1]))}" height="{round(float(m[2]))}"', s, count=1)
        s = re.sub(r"font-family: [^;\"]+", 'font-family: ' + SANS, s)
        for ch in ('・', '·', '—'):
            assert ch not in s
        pathlib.Path(path).write_text(s)

    # activity
    H = 1130
    fig = figure(H)
    ax = fig.add_axes([310 / W, 90 / H, (W - 330) / W, (H - 220) / H])
    for i, row in enumerate(rows):
        color = color_of(row['label'])
        for run in row['runs']:
            a, b = mdates.date2num(stamp(run['start'])), mdates.date2num(stamp(run['end']))
            ax.broken_barh([(a, max(b - a, 1 / 86400))], (i - .3, .6), facecolors=color, alpha=.6)
        points = row['points']
        ax.scatter([stamp(p['at']) for p in points], [i] * len(points), s=8, color=color, zorder=3)
        for c in row['compactions']:
            ax.scatter(stamp(c['end']), i, marker='D', color='#111111', s=50, zorder=4)
    ax.set_yticks(range(len(rows)), [r['label'] for r in rows])
    ax.set_ylim(len(rows) - .5, -.5)
    ax.set_xlim(start, end)
    ax.xaxis.set_major_locator(mdates.HourLocator(byhour=range(0, 24, 2), tz=tz))
    ax.xaxis.set_major_formatter(mdates.DateFormatter('%H:%M', tz=tz))
    ax.set_xlabel('2026-11-14 Toronto (EST)', labelpad=14)
    ax.grid(axis='x', alpha=.15)
    fig.text(*px(fig, 24, 44), '20 threads: research, implementation, production, event', fontsize=24,
             fontweight='bold')
    fig.legend(handles=[Patch(color='#888888', alpha=.6, label='Run interval (incl. waits)'),
                        Line2D([], [], ls='', marker='o', ms=6, color='#555555', label='Model response'),
                        Line2D([], [], ls='', marker='D', ms=9, color='#111111', label='Compaction (14)')],
               loc='upper left', bbox_to_anchor=px(fig, 14, 60), ncol=3, frameon=False, handlelength=1.2,
               columnspacing=1.6, borderaxespad=0)
    save(fig, 'activity')

    # context
    threads = list(rows)
    priority = {'Main': 0, 'Meta': 1, 'payproof_implementation': 2, 'video_tools': 3, 'pitch_deck': 4}
    threads.sort(key=lambda r: priority.get(r['label'], 5))
    H = 1590
    fig = figure(H)
    left, right, top, bottom, gx, gy, nr, nc = 100, 24, 180, 90, 44, 84, 7, 3
    aw = (W - left - right - gx * (nc - 1)) / nc
    ah = (H - top - bottom - gy * (nr - 1)) / nr
    axes = []
    for k, row in enumerate(threads):
        i, j = divmod(k, nc)
        x0 = left + j * (aw + gx)
        y1 = top + i * (ah + gy) + ah
        ax = fig.add_axes([x0 / W, 1 - y1 / H, aw / W, ah / H])
        axes.append(ax)
        xs, ys = [], []
        for p in row['points']:
            at = stamp(p['at'])
            if xs and at - xs[-1] > dt.timedelta(minutes=30):
                xs.append(at)
                ys.append(float('nan'))
            xs.append(at)
            ys.append(p['input'] / 1000)
        ax.plot(xs, ys, color=color_of(row['label']), lw=1.6)
        for c in row['compactions']:
            ax.axvline(stamp(c['end']), color='#111111', ls=':', lw=1.2)
        ax.set_title(row['label'], loc='left', fontsize=20, pad=8)
        ax.set_ylim(0, 475)
        ax.set_yticks([0, 250, 475])
        ax.set_xlim(start, end)
        ax.grid(alpha=.12)
        ax.xaxis.set_major_locator(mdates.HourLocator(byhour=[10, 14, 18], tz=tz))
        ax.xaxis.set_major_formatter(mdates.DateFormatter('%H:%M', tz=tz))
        if j:
            ax.tick_params(labelleft=False)
    fig.text(*px(fig, 24, 44), 'Request input size for each thread', fontsize=24, fontweight='bold')
    fig.text(*px(fig, 24, 82), 'Input tokens per response (thousands); dotted lines: compactions', fontsize=20)
    fig.text(*px(fig, 24, 112), 'Not cumulative usage', fontsize=20, color='#555555')
    fig.text(*px(fig, 30, top + (H - top - bottom) / 2), 'Input tokens (thousands)', rotation=90,
             va='center', ha='center', fontsize=20)
    fig.text(*px(fig, left + (W - left - right) / 2, H - 24), 'Toronto (EST)', ha='center', fontsize=20)
    save(fig, 'context')

    # usage
    major = sorted(rows, key=lambda r: r['usage'].get('input_tokens', 0), reverse=True)
    H = 1060
    fig = figure(H)
    ax = fig.add_axes([310 / W, 100 / H, (W - 340) / W, (H - 180) / H])
    cached = [r['usage'].get('cached_input_tokens', 0) / 1e6 for r in major]
    fresh = [(r['usage'].get('input_tokens', 0) - r['usage'].get('cached_input_tokens', 0)) / 1e6 for r in major]
    ax.barh(range(len(major)), cached, label='Cached input', color='#90b8d8')
    ax.barh(range(len(major)), fresh, left=cached, label='Other input (incl. cache creation)', color='#bb4430')
    ax.set_yticks(range(len(major)), [r['label'] for r in major])
    ax.set_ylim(len(major) - .5, -.6)
    ax.set_xlabel('Cumulative input tokens (millions, incl. repeated context)', labelpad=14)
    ax.legend(loc='lower right', frameon=False)
    ax.grid(axis='x', alpha=.12)
    fig.text(*px(fig, 24, 44), '911.4M input tokens, 98.85% cached input', fontsize=24, fontweight='bold')
    save(fig, 'usage')

    # timeline
    milestones = [
        ('09:27', 'First prompt'),
        ('10:07', 'Repository created'),
        ('10:42', 'Core implementation committed'),
        ('10:50', 'Independent HTTP check reported'),
        ('11:54', 'Site and slides committed'),
        ('13:28', 'Voice round trip via API'),
        ('14:10', 'First submission'),
        ('16:17', 'Voice works with my own mic'),
        ('16:56', 'Final video submitted'),
        ('18:52', 'First-round judging done'),
        ('19:54', 'Finalists announced'),
    ]
    H = 770
    fig = figure(H)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, W)
    ax.set_ylim(H, 0)
    ax.axis('off')
    ax.text(24, 50, 'Milestones of the day (2026-11-14, Toronto EST)', fontsize=24, fontweight='bold', va='baseline')
    y0, step = 116, 52
    ys = [y0 + i * step for i in range(len(milestones))]
    ax.plot([330, 330], [ys[0], ys[-1]], color='#999999', lw=1.5, zorder=1)
    for (hm, label), y in zip(milestones, ys):
        ax.plot([330], [y], 'o', color=palette[0], ms=10, zorder=3)
        ax.text(306, y, hm, ha='right', va='center', fontsize=20, fontweight='bold', color='#333333')
        ax.text(356, y, label, ha='left', va='center', fontsize=20)
    dy = (ys[8] + ys[9]) / 2
    ax.plot([250, 900], [dy, dy], color=palette[1], ls='--', lw=1.8)
    ax.text(1076, dy, '17:00 deadline', ha='right', va='center', fontsize=20, color=palette[1], fontweight='bold')
    for x, a, b, label in [(40, 2, 8, '6h14m'), (150, 6, 8, '2h46m')]:
        ax.annotate('', xy=(x, ys[b]), xytext=(x, ys[a]), arrowprops=dict(arrowstyle='<->', color='#555555', lw=1.5))
        ax.text(x + 14, (ys[a] + ys[b]) / 2, label, ha='left', va='center', fontsize=20, color='#555555',
                fontweight='bold')
    ax.text(24, ys[-1] + 66, '6h14m: core implementation to final video', fontsize=20, color='#555555', va='center')
    ax.text(24, ys[-1] + 100, '2h46m: first submission to final update', fontsize=20, color='#555555', va='center')
    save(fig, 'timeline')


if __name__ == '__main__':
    main()
