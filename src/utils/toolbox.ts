export function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

export function bMinusASortFn<T>(func: (value: T) => number) {
  return (a: T, b: T) => func(b) - func(a);
}
