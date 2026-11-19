# 语法样本

这份样本覆盖第一版支持的全部内容类型，用来检查编辑器载入后再取回的 Markdown 是否和原文一致。

## 行内格式

一段文字里有**粗体**、*斜体*、~~删除线~~、`行内代码`，还有一个[链接](https://example.com/docs?id=1)。

中英文混排 English words 与数字 12345，以及全角标点：“引号”、——破折号、……省略号。

特殊字符不应该被改写：3 * 4 = 12，a_b_c，路径 C:\Users\me，尖括号 <T>，以及 # 不是标题。

## 标题层级

### 三级标题

正文段落。

## 列表

- 无序列表第一项
- 无序列表第二项
  - 嵌套一层
    - 嵌套两层
- 无序列表第三项

1. 有序列表第一项
2. 有序列表第二项
   1. 嵌套有序
   2. 嵌套有序
3. 有序列表第三项

- [x] 已完成的任务
- [ ] 未完成的任务
  - [ ] 嵌套任务

## 引用

> 引用里的第一段。
>
> 引用里的第二段，带**粗体**。

## 代码

```java
public class RetryDemo {
    private static final int MAX = 3;

    public static void main(String[] args) {
        for (int i = 0; i < MAX; i++) {
            System.out.println("第 " + i + " 次重试");
        }
    }
}
```

```python
def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)
```

```
没有标注语言的代码块
    保留    多个空格
```

```makefile
build:
	go build -o bin/app ./cmd/app
```

## 表格

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `consumeTimeout` | 15 | 消费超时，单位分钟 |
| `maxReconsumeTimes` | 16 | 最大重试次数 |

## 图片

![消费耗时曲线](/files/2026/11/0123456789abcdef0123456789abcdef.png)

## 分割线

上面的内容。

---

下面的内容。
