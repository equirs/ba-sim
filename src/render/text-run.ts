/** Text in one color, as the client's color tags split a line. */
export interface TextRun {
  readonly text: string;
  /** "#rrggbb" */
  readonly color: string;
}
