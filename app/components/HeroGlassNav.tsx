export default function HeroGlassNav() {
  return (
    <div className="landing-nav-glass">
      <nav className="landing-nav-links" aria-label="主导航">
        <a href="/radar?view=agent&agentView=top" className="landing-nav-desktop">AI 自动赚钱</a>
        <a href="/radar?view=human" className="landing-nav-desktop">真人远程接单</a>
        <span className="landing-nav-divider landing-nav-desktop" aria-hidden="true" />
        <a href="/radar?view=watchlist" className="landing-nav-desktop landing-nav-muted">待核实</a>
        <a href="/radar?view=agent&agentView=pitfall" className="landing-nav-mobile">避坑名单</a>
      </nav>
    </div>
  );
}
