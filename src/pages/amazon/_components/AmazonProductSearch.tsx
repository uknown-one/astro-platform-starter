import { useState } from "react";

interface ProductInfo {
  asin: string;
  title: string;
  price: string | null;
  currency: string | null;
  imageUrl: string | null;
  detailPageUrl: string;
  affiliateUrl: string;
}

interface SearchResult {
  success: boolean;
  products?: ProductInfo[];
  error?: string;
}

export function AmazonProductSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError(null);
    setResults([]);

    try {
      const response = await fetch(`/api/amazon-product?q=${encodeURIComponent(query.trim())}`);
      const data: SearchResult = await response.json();

      if (data.success && data.products) {
        setResults(data.products);
      } else {
        setError(data.error || "No products found");
      }
    } catch (err) {
      setError("Failed to search products. Please try again.");
      console.error("Search error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search Form */}
      <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter product name or ASIN (e.g., B0XXXXXXXXX)"
          className="flex-1 px-4 py-3 rounded-lg bg-dark text-white border border-gray-600
                     focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent
                     placeholder-gray-400"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-6 py-3 rounded-lg bg-teal-600 text-white font-medium
                     hover:bg-teal-700 transition-colors
                     disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? "Searching..." : "Search Amazon"}
        </button>
      </form>

      {/* Error Message */}
      {error && (
        <div className="p-4 rounded-lg bg-red-900/30 border border-red-600 text-red-200">
          {error}
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-500"></div>
        </div>
      )}

      {/* Results Grid */}
      {results.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {results.map((product) => (
            <ProductCard key={product.asin} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}

function ProductCard({ product }: { product: ProductInfo }) {
  const { asin, title, price, imageUrl, affiliateUrl } = product;

  return (
    <div className="rounded-xl bg-dark border border-gray-700 overflow-hidden flex flex-col">
      {/* Product Image */}
      <div className="aspect-square bg-gray-800 flex items-center justify-center p-4">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={title}
            className="max-w-full max-h-full object-contain"
          />
        ) : (
          <div className="text-gray-500 text-center">
            <svg
              className="w-16 h-16 mx-auto mb-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            No image
          </div>
        )}
      </div>

      {/* Product Info */}
      <div className="p-4 flex-1 flex flex-col">
        <h3 className="font-medium text-white line-clamp-2 mb-2">{title}</h3>

        <div className="text-sm text-gray-400 mb-2">
          ASIN: <span className="font-mono text-gray-300">{asin}</span>
        </div>

        {price && (
          <div className="text-xl font-bold text-teal-400 mb-4">{price}</div>
        )}

        <div className="mt-auto space-y-2">
          {/* Buy on Amazon Button */}
          <a
            href={affiliateUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full px-4 py-3 rounded-lg bg-amazon-orange text-center
                       font-medium text-gray-900 hover:bg-amazon-orange-dark transition-colors"
          >
            Buy on Amazon
          </a>

          {/* Add to Cart Link (opens Amazon with tag) */}
          <a
            href={`https://www.amazon.com/dp/${asin}?tag=${getPartnerTag()}`}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full px-4 py-2 rounded-lg border border-gray-600 text-center
                       text-gray-300 hover:bg-gray-700 transition-colors text-sm"
          >
            View Product Details
          </a>
        </div>
      </div>
    </div>
  );
}

// Get partner tag from the page (set via data attribute or use default placeholder)
function getPartnerTag(): string {
  if (typeof window !== "undefined") {
    const container = document.querySelector("[data-partner-tag]");
    if (container) {
      return container.getAttribute("data-partner-tag") || "your-tag-20";
    }
  }
  return "your-tag-20";
}

export default AmazonProductSearch;
