import type { Context, Config } from "@netlify/functions";
import { createHmac, createHash } from "crypto";

// Amazon PA-API v5 configuration
const PAAPI_HOST = "webservices.amazon.com";
const PAAPI_REGION = "us-east-1";
const PAAPI_SERVICE = "ProductAdvertisingAPI";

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

// Generate AWS Signature V4 for PA-API requests
function sign(key: Buffer, msg: string): Buffer {
  return createHmac("sha256", key).update(msg, "utf8").digest();
}

function getSignatureKey(
  key: string,
  dateStamp: string,
  regionName: string,
  serviceName: string
): Buffer {
  const kDate = sign(Buffer.from("AWS4" + key, "utf8"), dateStamp);
  const kRegion = sign(kDate, regionName);
  const kService = sign(kRegion, serviceName);
  const kSigning = sign(kService, "aws4_request");
  return kSigning;
}

function sha256Hash(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

function createAuthorizationHeader(
  accessKey: string,
  secretKey: string,
  host: string,
  region: string,
  service: string,
  httpMethod: string,
  canonicalUri: string,
  payload: string,
  amzDate: string,
  dateStamp: string,
  amzTarget: string
): string {
  const contentType = "application/json; charset=UTF-8";
  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\nx-amz-date:${amzDate}\nx-amz-target:${amzTarget}\n`;
  const signedHeaders = "content-type;host;x-amz-date;x-amz-target";

  const payloadHash = sha256Hash(payload);

  const canonicalRequest = `${httpMethod}\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const algorithm = "AWS4-HMAC-SHA256";
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const stringToSign = `${algorithm}\n${amzDate}\n${credentialScope}\n${sha256Hash(canonicalRequest)}`;

  const signingKey = getSignatureKey(secretKey, dateStamp, region, service);
  const signature = createHmac("sha256", signingKey)
    .update(stringToSign, "utf8")
    .digest("hex");

  const authorizationHeader = `${algorithm} Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return authorizationHeader;
}

async function searchProducts(
  keywords: string,
  accessKey: string,
  secretKey: string,
  partnerTag: string,
  marketplace: string = "www.amazon.com"
): Promise<SearchResult> {
  const host = PAAPI_HOST;
  const region = PAAPI_REGION;
  const service = PAAPI_SERVICE;
  const httpMethod = "POST";
  const canonicalUri = "/paapi5/searchitems";
  const amzTarget = "com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems";

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.substring(0, 8);

  const payload = JSON.stringify({
    Keywords: keywords,
    PartnerTag: partnerTag,
    PartnerType: "Associates",
    Marketplace: marketplace,
    Resources: [
      "Images.Primary.Large",
      "ItemInfo.Title",
      "Offers.Listings.Price",
      "ItemInfo.ByLineInfo"
    ]
  });

  const authorizationHeader = createAuthorizationHeader(
    accessKey,
    secretKey,
    host,
    region,
    service,
    httpMethod,
    canonicalUri,
    payload,
    amzDate,
    dateStamp,
    amzTarget
  );

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=UTF-8",
    "Host": host,
    "X-Amz-Date": amzDate,
    "X-Amz-Target": amzTarget,
    "Authorization": authorizationHeader
  };

  try {
    const response = await fetch(`https://${host}${canonicalUri}`, {
      method: httpMethod,
      headers,
      body: payload
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("PA-API Error:", errorText);
      return { success: false, error: `API Error: ${response.status}` };
    }

    const data = await response.json();

    if (!data.SearchResult?.Items) {
      return { success: false, error: "No products found" };
    }

    const products: ProductInfo[] = data.SearchResult.Items.map((item: any) => ({
      asin: item.ASIN,
      title: item.ItemInfo?.Title?.DisplayValue || "Unknown Title",
      price: item.Offers?.Listings?.[0]?.Price?.DisplayAmount || null,
      currency: item.Offers?.Listings?.[0]?.Price?.Currency || null,
      imageUrl: item.Images?.Primary?.Large?.URL || null,
      detailPageUrl: item.DetailPageURL,
      affiliateUrl: item.DetailPageURL
    }));

    return { success: true, products };
  } catch (error) {
    console.error("Search error:", error);
    return { success: false, error: String(error) };
  }
}

async function getProductByAsin(
  asin: string,
  accessKey: string,
  secretKey: string,
  partnerTag: string,
  marketplace: string = "www.amazon.com"
): Promise<SearchResult> {
  const host = PAAPI_HOST;
  const region = PAAPI_REGION;
  const service = PAAPI_SERVICE;
  const httpMethod = "POST";
  const canonicalUri = "/paapi5/getitems";
  const amzTarget = "com.amazon.paapi5.v1.ProductAdvertisingAPIv1.GetItems";

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.substring(0, 8);

  const payload = JSON.stringify({
    ItemIds: [asin],
    PartnerTag: partnerTag,
    PartnerType: "Associates",
    Marketplace: marketplace,
    Resources: [
      "Images.Primary.Large",
      "ItemInfo.Title",
      "Offers.Listings.Price",
      "ItemInfo.ByLineInfo"
    ]
  });

  const authHeader = createAuthorizationHeader(
    accessKey,
    secretKey,
    host,
    region,
    service,
    httpMethod,
    canonicalUri,
    payload,
    amzDate,
    dateStamp,
    amzTarget
  );

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=UTF-8",
    "Host": host,
    "X-Amz-Date": amzDate,
    "X-Amz-Target": amzTarget,
    "Authorization": authHeader
  };

  try {
    const response = await fetch(`https://${host}${canonicalUri}`, {
      method: httpMethod,
      headers,
      body: payload
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("PA-API Error:", errorText);
      return { success: false, error: `API Error: ${response.status}` };
    }

    const data = await response.json();

    if (!data.ItemsResult?.Items) {
      return { success: false, error: "Product not found" };
    }

    const products: ProductInfo[] = data.ItemsResult.Items.map((item: any) => ({
      asin: item.ASIN,
      title: item.ItemInfo?.Title?.DisplayValue || "Unknown Title",
      price: item.Offers?.Listings?.[0]?.Price?.DisplayAmount || null,
      currency: item.Offers?.Listings?.[0]?.Price?.Currency || null,
      imageUrl: item.Images?.Primary?.Large?.URL || null,
      detailPageUrl: item.DetailPageURL,
      affiliateUrl: item.DetailPageURL
    }));

    return { success: true, products };
  } catch (error) {
    console.error("GetItems error:", error);
    return { success: false, error: String(error) };
  }
}

// Check if string looks like an ASIN (10 alphanumeric characters starting with B0)
function isAsin(str: string): boolean {
  return /^[A-Z0-9]{10}$/i.test(str) && (str.startsWith("B0") || str.startsWith("b0"));
}

export default async (req: Request, context: Context) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      }
    });
  }

  // Get credentials from environment variables
  const accessKey = Netlify.env.get("AMAZON_ACCESS_KEY");
  const secretKey = Netlify.env.get("AMAZON_SECRET_KEY");
  const partnerTag = Netlify.env.get("AMAZON_PARTNER_TAG");
  const marketplace = Netlify.env.get("AMAZON_MARKETPLACE") || "www.amazon.com";

  if (!accessKey || !secretKey || !partnerTag) {
    return new Response(
      JSON.stringify({
        success: false,
        error: "Missing Amazon PA-API credentials. Please configure AMAZON_ACCESS_KEY, AMAZON_SECRET_KEY, and AMAZON_PARTNER_TAG environment variables."
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" }
      }
    );
  }

  const url = new URL(req.url);
  const query = url.searchParams.get("q") || url.searchParams.get("query");

  if (!query) {
    return new Response(
      JSON.stringify({
        success: false,
        error: "Missing query parameter. Use ?q=<search term or ASIN>"
      }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" }
      }
    );
  }

  let result: SearchResult;

  if (isAsin(query)) {
    // Query looks like an ASIN, fetch specific product
    result = await getProductByAsin(query, accessKey, secretKey, partnerTag, marketplace);
  } else {
    // Perform keyword search
    result = await searchProducts(query, accessKey, secretKey, partnerTag, marketplace);
  }

  return new Response(JSON.stringify(result), {
    status: result.success ? 200 : 400,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=300" // Cache for 5 minutes
    }
  });
};

export const config: Config = {
  path: "/api/amazon-product"
};
