type PageHeaderProps = {
  kicker?: string;
  title: string;
  lede?: string;
  actions?: React.ReactNode;
};

export function PageHeader({ kicker, title, lede, actions }: PageHeaderProps) {
  return (
    <header className="page-header mb-8 grid gap-3 border-b border-line pb-6">
      {kicker ? <p className="kicker mb-0">{kicker}</p> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid min-w-0 gap-2">
          <h1 className="page-title mb-0">{title}</h1>
          {lede ? <p className="lede mb-0">{lede}</p> : null}
        </div>
        {actions ? <div className="actions shrink-0">{actions}</div> : null}
      </div>
    </header>
  );
}
