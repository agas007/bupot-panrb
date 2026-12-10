import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteObjectStorageObject,
  getObjectStorageConfig,
  getObjectStorageObject,
  putObjectStorageObject,
} from "../src/lib/object-storage.ts";

const withEnv = async (
  overrides: Record<string, string | undefined>,
  fn: () => Promise<void> | void,
) => {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key]);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  try {
    await fn();
  } finally {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
};

const minioEnv = {
  S3_ENDPOINT: "https://storage.example.test",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY: "test-access",
  S3_SECRET_KEY: "test-secret",
  S3_BUCKET_NAME: "bupot-test",
  S3_FORCE_PATH_STYLE: "true",
};

test("getObjectStorageConfig returns null when unconfigured and throws when partial", async () => {
  await withEnv(
    {
      S3_ENDPOINT: undefined,
      S3_ACCESS_KEY: undefined,
      S3_SECRET_KEY: undefined,
      S3_BUCKET_NAME: undefined,
    },
    () => {
      assert.equal(getObjectStorageConfig(), null);
    },
  );

  await withEnv(
    {
      S3_ENDPOINT: "https://storage.example.test",
      S3_ACCESS_KEY: undefined,
      S3_SECRET_KEY: undefined,
      S3_BUCKET_NAME: undefined,
    },
    () => {
      assert.throws(() => getObjectStorageConfig(), /Incomplete object storage configuration/);
    },
  );
});

test("putObjectStorageObject signs and sends binary payload to path-style MinIO URL", async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  let capturedMethod = "";
  let capturedHeaders: Record<string, string> = {};
  let capturedBody: Uint8Array | undefined;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method || "";
    capturedHeaders = Object.fromEntries(new Headers(init?.headers).entries());
    capturedBody = init?.body instanceof Uint8Array ? init.body : undefined;
    return new Response(null, { status: 200 });
  }) as typeof fetch;

  try {
    await withEnv(minioEnv, async () => {
      const payload = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
      const result = await putObjectStorageObject({
        objectKey: "archive-dossiers/IDX-01/sample.pdf",
        body: payload,
        contentType: "application/pdf",
      });

      assert.deepEqual(result, {
        bucketName: "bupot-test",
        objectKey: "archive-dossiers/IDX-01/sample.pdf",
      });
      assert.equal(
        capturedUrl,
        "https://storage.example.test/bupot-test/archive-dossiers/IDX-01/sample.pdf",
      );
      assert.equal(capturedMethod, "PUT");
      assert.equal(capturedHeaders["content-type"], "application/pdf");
      assert.match(capturedHeaders.authorization, /^AWS4-HMAC-SHA256 Credential=test-access\//);
      assert.deepEqual(capturedBody, payload);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("getObjectStorageObject returns null on 404 and deleteObjectStorageObject succeeds on 404", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(null, { status: 404 })) as typeof fetch;

  try {
    await withEnv(minioEnv, async () => {
      const missing = await getObjectStorageObject("archive-dossiers/missing.pdf");
      assert.equal(missing, null);

      const deleted = await deleteObjectStorageObject("archive-dossiers/missing.pdf");
      assert.equal(deleted, true);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
