export function getVariantKeys<Options extends Record<string, string>>(options: Options) {
  return Object.keys(options).filter((key): key is Extract<keyof Options, string> =>
    Object.hasOwn(options, key),
  );
}
