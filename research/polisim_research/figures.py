"""Publication figures. One font size system, vector output, palette validated for colour-vision deficiency."""
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

INK, MUTED, GRID = "#191919", "#666666", "#e4e4e4"
C = ["#257de0", "#f47230", "#00b894", "#f2a600"]
plt.rcParams.update({"font.size": 8, "axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": MUTED, "axes.linewidth": 0.6, "axes.labelcolor": INK, "xtick.color": MUTED, "ytick.color": MUTED, "text.color": INK, "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.6, "axes.axisbelow": True, "svg.fonttype": "none", "pdf.fonttype": 42, "svg.hashsalt": "polisim", "legend.frameon": False, "lines.linewidth": 1.5})


def save(fig, base):
    base.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(base.with_suffix(".svg"), bbox_inches="tight", metadata={"Date": None})
    fig.savefig(base.with_suffix(".pdf"), bbox_inches="tight", metadata={"CreationDate": None})
    plt.close(fig)


def forest(rows, base, xlabel):
    """rows: list of (label, effect, lo, hi, arm index)."""
    arms = sorted({r[4] for r in rows}, key=lambda a: a[0])
    fig, ax = plt.subplots(figsize=(5.6, 0.32 * len(rows) + 1))
    for i, (_, e, lo, hi, a) in enumerate(rows):
        c = C[(a[0] - 1) % len(C)]
        ax.plot([lo, hi], [i, i], color=c, solid_capstyle="round")
        ax.plot(e, i, "o", color=c, ms=6, mec="white", mew=1)
    ax.axvline(0, color=MUTED, lw=1, ls=(0, (6, 4)))
    ax.set_yticks(range(len(rows)), [r[0] for r in rows])
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel(xlabel)
    if len(arms) > 1:
        ax.legend(handles=[plt.Line2D([], [], marker="o", color=C[(i - 1) % len(C)], label=n) for i, n in arms], loc="lower left", bbox_to_anchor=(0, 1), ncols=3)
    save(fig, base)


def strip(groups, base, ylabel):
    """groups: list of (label, values). Every replication is drawn; the bar is the mean."""
    fig, ax = plt.subplots(figsize=(1.1 * len(groups) + 1.4, 2.6))
    rng = np.random.default_rng(0)
    for i, (_, v) in enumerate(groups):
        v = np.asarray(v, float)
        ax.scatter(i + rng.uniform(-0.18, 0.18, len(v)), v, s=6, color=C[0], alpha=0.35, lw=0)
        ax.plot([i - 0.28, i + 0.28], [np.nanmean(v)] * 2, color=INK, lw=2)
    ax.set_xticks(range(len(groups)), [g[0] for g in groups])
    ax.grid(axis="x", visible=False)
    ax.set_ylabel(ylabel)
    save(fig, base)


def heatmap(M, rows, cols, base, label):
    from matplotlib.colors import LinearSegmentedColormap

    cm = LinearSegmentedColormap.from_list("div", ["#1757ac", "#84b9f3", "#efefef", "#f3a0a0", "#c22f30"])
    M = np.asarray(M, float)
    v = np.nanmax(np.abs(M)) or 1
    fig, ax = plt.subplots(figsize=(0.85 * len(cols) + 2, 0.36 * len(rows) + 1.2))
    im = ax.imshow(M, cmap=cm, vmin=-v, vmax=v, aspect="auto")
    ax.set_xticks(range(len(cols)), cols, rotation=30, ha="right")
    ax.set_yticks(range(len(rows)), rows)
    ax.grid(False)
    for i in range(len(rows)):
        for j in range(len(cols)):
            if np.isfinite(M[i, j]):
                ax.text(j, i, f"{M[i, j]:.2f}", ha="center", va="center", color="white" if abs(M[i, j]) > 0.75 * v else INK, fontsize=7)
    fig.colorbar(im, ax=ax, label=label, shrink=0.8)
    save(fig, base)


def acf_plot(series, band, base, ylabel):
    """series: list of (label, values by lag 1..n)."""
    fig, ax = plt.subplots(figsize=(4.8, 2.6))
    for i, (n, v) in enumerate(series):
        ax.plot(range(1, len(v) + 1), v, color=C[i % len(C)], label=n)
    ax.axhspan(-band, band, color=GRID, lw=0)
    ax.set_xlabel("Lag (trading days)")
    ax.set_ylabel(ylabel)
    ax.legend()
    save(fig, base)
