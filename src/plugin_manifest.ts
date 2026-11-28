export interface PluginManifestEntry {
  sha256: string;
}

export type PluginManifest = Record<string, PluginManifestEntry>;

// Signature over canonical JSON of PLUGIN_MANIFEST
export const PLUGIN_MANIFEST_SIGNATURE_BASE64 =
  "1KgmIXxZNjdh013VkTJWx8qfwYbz+8k+ARrsHRsj8qkETiFUqCsXnfTFB8uPpwoHZDykytLYBT1RMUF9B6vvCQ==";

// SHA-256 values are for raw plugin source text under ./src/plugins/*.ts
export const PLUGIN_MANIFEST: PluginManifest = {
  asset: {
    sha256: "33a21d72be6905dbbd56519e96a0221f883ebb780e99f4251a693b2369c2b4b2",
  },
  blink: {
    sha256: "d18a9bee931267c3b31638e4dea8b6bef0a24f9b970f8958a24f0896bbaa552a",
  },
  choice: {
    sha256: "a034ce56d0be7b5b8e9cd3bb1a1011c39ecfc046ffe726466ad979ee9e8a5499",
  },
  clear: {
    sha256: "3b6e8ed400cb16ab1da2655e6e340a3c4a0899deffd89092b5f4b44a417de947",
  },
  effect: {
    sha256: "7a7369561ee3ffac1bdc13f27489d2c9bf096e1a9f751cd4d3977e32d62d276a",
  },
  hide: {
    sha256: "5ceb405dc3e758b6561f45bd4ce8f2fca406eda576d06a0df25358545dcf6446",
  },
  menu: {
    sha256: "9710a79a1218607f1a56aac08785b8e89cfd31438e1f10c4269edb7f1cc2bceb",
  },
  overlay: {
    sha256: "6254620c01b6ad52fd4b4926a6ff162dc4a0499fcb02fdc33320aa1ee2979957",
  },
  say: {
    sha256: "164109c16a91ba2283b5997e8b95ffd049aa20f3929d4c55939d52dc97746c8b",
  },
  set: {
    sha256: "76d84974c7d268b0d766503b56f4c1f4685a25324cb85404f79a34f15cb595e7",
  },
};
