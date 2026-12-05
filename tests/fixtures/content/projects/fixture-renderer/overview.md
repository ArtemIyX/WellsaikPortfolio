## Pipeline

This test document covers two rendering stages and `C++` identifiers.

<!-- Private test marker must stay out of HTML and the search index. -->

![Two rendering stages](asset:projects/fixture-renderer/diagram.svg)

Read about the [fixture toolkit](/projects/fixture-toolkit/) or skip to [results](#results).

### Results

| Stage | Output |
| --- | --- |
| First | Geometry |
| Second | Frame |

```cpp
struct Frame { int count; };
```
