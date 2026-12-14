import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../api.js';
import { Empty, ProductCard, SearchBar, Status, TopBar } from '../ui.jsx';

export function Categories() {
  const { data, loading, error } = useApi('/categories');
  return (
    <main>
      <TopBar title="Categories" />
      <Status loading={loading} error={error} />
      <div className="category-grid">
        {data?.map((c) => (
          <Link key={c.slug} to={`/products?category=${c.slug}`}>
            <img src={c.image} alt="" />
            <span>{c.name}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}

export function Listing() {
  const [params, setParams] = useSearchParams();
  const { data, loading, error } = useApi(`/products?${params}`);
  const categories = useApi('/categories').data;
  const facets = useApi('/facets').data;

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const select = (key, label, options) => (
    <select value={params.get(key) || ''} onChange={(e) => set(key, e.target.value)} aria-label={label} className={params.get(key) ? 'on' : ''}>
      <option value="">{label}</option>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  );
  const toggle = (key, label) => (
    <button className={params.get(key) ? 'chip on' : 'chip'} onClick={() => set(key, params.get(key) ? '' : '1')} aria-pressed={Boolean(params.get(key))}>
      {label}
    </button>
  );

  const title = categories?.find((c) => c.slug === params.get('category'))?.name
    || (params.get('offers') && 'Offers') || (params.get('new') && 'New Arrivals') || 'All Furniture';

  return (
    <main>
      <TopBar title={title} />
      <SearchBar key={params.get('q') || ''} initial={params.get('q') || ''} />
      <div className="listing">
      <div className="filters">
        <h3>Filters</h3>
        {select('sort', 'Sort', [['popular', 'Popular'], ['new', 'Newest'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['rating', 'Top rated']])}
        {select('category', 'Type', categories?.map((c) => [c.slug, c.name]) || [])}
        {select('maxPrice', 'Price', [10000, 20000, 30000, 50000].map((n) => [n, `Under ₹${n.toLocaleString('en-IN')}`]))}
        {['material', 'brand', 'colour'].map((key) => (
          <span key={key}>{select(key, key[0].toUpperCase() + key.slice(1), facets?.[key].map((v) => [v, v]) || [])}</span>
        ))}
        {toggle('inStock', 'In stock')}
        {toggle('offers', 'On offer')}
      </div>
      <div className="results">
      <Status loading={loading} error={error} />
      {data && (data.length ? (
        <div className="grid">{data.map((p) => <ProductCard key={p._id} product={p} />)}</div>
      ) : (
        <Empty title="No furniture matches">
          <button className="btn" onClick={() => setParams({})}>Clear search and filters</button>
        </Empty>
      ))}
      </div>
      </div>
    </main>
  );
}
