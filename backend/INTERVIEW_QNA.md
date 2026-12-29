# Interview Questions & Answers Assignment

## JavaScript (8 Questions)

**1. What is the Higher Order function & callback function in JavaScript?**
A Higher-Order function is any function that either takes one or more functions as arguments or returns a function as its result. A Callback function is the function that you pass into another function as an argument, which will be executed later inside that outer function. For example, in `array.map()`, `map` is the higher-order function, and the arrow function you pass inside it is the callback.

**2. What is Hoisting & closure in JavaScript?**
Hoisting is JavaScript's default behavior of moving variable and function declarations to the top of their scope before code execution. This is why you can call a function before it appears in the code. 
A Closure is a feature where an inner function remembers and has access to the variables of its outer function, even after the outer function has finished executing. 

**3. What is Scope in javascript?**
Scope determines the accessibility or visibility of variables, functions, and objects in specific parts of your code. JavaScript has three main types of scope: Global scope (accessible everywhere), Function scope (accessible only within the function), and Block scope (accessible only within `{}` blocks, introduced with `let` and `const`).

**4. What is the difference between Call, Apply, and Bind?**
All three are used to attach a specific `this` context to a function. 
- `call()` executes the function immediately and takes arguments one by one (comma-separated).
- `apply()` executes the function immediately but takes arguments as an array.
- `bind()` does not execute the function immediately; instead, it returns a new function with the bound `this` context that can be executed later.

**5. What is the difference between undefined and null?**
`undefined` means a variable has been declared but has not yet been assigned a value. It is the default value of uninitialized variables. `null` is an assignment value that represents the intentional absence of any object value. It means "nothing" or "empty." Also, `typeof undefined` is "undefined", whereas `typeof null` is "object" (which is a known JavaScript bug).

**6. What is a promise?**
A Promise is an object representing the eventual completion (or failure) of an asynchronous operation and its resulting value. It has three states: Pending (initial state), Fulfilled (operation successful), and Rejected (operation failed). It helps avoid "callback hell" by chaining `.then()` and `.catch()`.

**7. What is an event loop? How does javaScript handle asynchronous tasks?**
Because JavaScript is single-threaded, it uses the Event Loop to handle asynchronous operations. When an async task (like a network request or timer) is called, it is handed off to the Web APIs. Once finished, its callback is pushed to the Task Queue. The Event Loop constantly checks if the Call Stack is empty; if it is, it takes the first callback from the queue and pushes it to the stack for execution.

**8. How can you eliminate duplicate values from a JavaScript array?**
The most modern and efficient way is using the `Set` object, because a Set only stores unique values. You can pass the array into a Set, and then convert it back to an array using the spread operator: `const uniqueArray = [...new Set(originalArray)];`.


## TypeScript (8 Questions)

**1. What are the three main primitive data types in TypeScript?**
The three main primitive types are `string` (for text), `number` (for both integers and floating-point numbers), and `boolean` (for true/false values).

**2. What is an Interface in typescript?**
An Interface is a way to define a contract for the shape of an object. It specifies what properties and methods an object should have, and their respective types. Interfaces are exclusively used by TypeScript for type-checking during development and are completely removed in the compiled JavaScript.

**3. What is a type assertion in typescript?**
Type assertion is a way to tell the TypeScript compiler, "Trust me, I know what type this value is better than you do." It doesn't perform any special checking or restructuring of data; it just overrides the compiler's inferred type. It is usually done using the `as` keyword, like `value as string`.

**4. What are getters/setters?**
Getters and setters are special methods in a class that control access to a property. A `get` method is used to retrieve a value, allowing you to compute or format the value before returning it. A `set` method is used to assign a value, allowing you to add validation or logic before the property is actually modified.

**5. How do you define a type alias in TypeScript? & Explain the purpose of type aliases.**
You define a type alias using the `type` keyword, for example: `type User = { name: string; age: number; }`. The purpose of a type alias is to give a name to any valid TypeScript type (including primitives, unions, and tuples) so you can reuse it throughout your codebase, making the code cleaner and more readable.

**6. What is the difference between public, private, and protected access modifiers?**
- `public`: The default modifier. The property or method can be accessed from anywhere.
- `private`: The property or method can only be accessed from within the exact class it was defined in.
- `protected`: Similar to private, but the property or method can also be accessed from subclasses (children classes) that extend the original class.

**7. Describe the difference between any and unknown types in Typescript. When would you use each?**
Both allow a variable to hold any type of value. However, `any` completely disables type checking, meaning you can call any method on it, which is unsafe. `unknown` is a safer alternative; you cannot perform operations on an `unknown` value until you perform a type check (narrowing) to prove what type it actually is. Use `unknown` when you are unsure of data coming from a 3rd party API, and avoid `any` whenever possible.

**8. Describe the difference between interface and type in TypeScript.**
Both are used to define the shape of data, but `interface` is specifically for defining object structures and can be merged (declaration merging) if you define the same interface twice. `type` (Type Alias) is more flexible; it can define objects but also unions, intersections, and primitives. Types cannot be merged after being created.


## Next.js (8 Questions)

**1. How does Next.js differ from a traditional React application?**
A traditional React app is a Single Page Application (SPA) where the browser downloads an empty HTML file and a large JavaScript bundle to render the UI on the client-side. Next.js is a full-stack framework that provides Server-Side Rendering (SSR) and Static Site Generation (SSG) out of the box, meaning HTML is generated on the server and sent to the browser, leading to better SEO and faster initial load times.

**2. What are the advantages of using Next.js for server-side rendering?**
The main advantages are vastly improved SEO (because search engine crawlers immediately see the fully rendered HTML content), faster First Contentful Paint (FCP) since the user doesn't have to wait for JavaScript to execute to see the page, and better performance on low-end devices.

**3. Explain the difference between SSR and SSG.**
SSR (Server-Side Rendering) generates the HTML for a page on every single request. It's great for highly dynamic data that changes constantly. SSG (Static Site Generation) generates the HTML once at build time. The same HTML is reused for every request, making it extremely fast and cheap to host. It's perfect for blogs or documentation.

**4. What is the getStaticProps function in Next.js?**
In the Next.js Pages router, `getStaticProps` is an async function used to fetch data at build time. It tells Next.js to pre-render the page into static HTML using the props returned by this function, which is the core mechanism of Static Site Generation (SSG).

**5. What is the getServerSideProps function in Next.js?**
In the Next.js Pages router, `getServerSideProps` is an async function that fetches data on every single request. It runs strictly on the server and passes the fetched data as props to the page component, enabling Server-Side Rendering (SSR).

**6. What is the purpose of the next.config.js file?**
It is the central configuration file for a Next.js project. It allows developers to customize the webpack config, set up environment variables, configure image optimization domains, handle redirects and rewrites, and enable experimental features.

**7. Explain how middleware works in Next.js.**
Middleware allows you to run code on the server before a request completes. It intercepts requests and can modify the response, rewrite the URL, redirect the user, or set cookies. It is highly useful for authentication checks, localization, and rate limiting across the entire application.

**8. How can you handle client-side navigation in Next.js?**
Client-side navigation is handled using the `<Link>` component provided by `next/link`, or programmatically using the `useRouter` hook. This approach does not trigger a full page reload; instead, it only fetches the necessary JSON data and updates the React components, resulting in a fast, SPA-like experience.


## Node.js (8 Questions)

**1. What is the difference between blocking I/O and Non-blocking I/O? and why is it significant?**
Blocking I/O means the execution of code stops and waits for a non-JavaScript operation (like reading a file or querying a database) to finish before moving to the next line. Non-blocking I/O means the operation is offloaded to the system, and Node.js continues executing the rest of the code. This is significant because Node.js is single-threaded; blocking I/O would freeze the entire server for all users, whereas non-blocking I/O allows it to handle thousands of concurrent requests efficiently.

**2. What is the Event loop in Node.js and what are its key features?**
The Event Loop is the heart of Node.js that enables non-blocking I/O operations. It constantly monitors the Call Stack and the Callback Queue. When async operations complete in the background, their callbacks are placed in the queue. The Event Loop pushes these callbacks onto the Call Stack to be executed whenever the stack is empty.

**3. How Node.js handles multiple tasks even after being single-threaded?**
Node.js handles multiple tasks through its Event-Driven, Non-Blocking I/O architecture. While the main thread runs JavaScript, slow I/O tasks are handed off to the underlying C++ libraries (libuv), which use a background worker pool (threads) provided by the operating system. When the OS finishes the task, it notifies Node.js via the Event Loop.

**4. What are Node.js and asynchronous programming? and how does it create a non-blocking UI?**
Node.js is a runtime environment for executing JavaScript on the server. Asynchronous programming is a paradigm where tasks run in the background without stopping the main thread. While Node.js itself doesn't have a UI (it's a server), acting non-blockingly ensures that the server can quickly respond to client UI requests without making the user wait for other users' tasks to finish.

**5. What are node.js streams? How does it work?**
Streams are collections of data that might not be available all at once and don't have to fit into memory. Instead of reading a whole 1GB file into RAM, a stream reads the file chunk by chunk, processing and sending data as it arrives. They are highly efficient for handling large files or continuous data like video streaming.

**6. What is middleware in node.js?**
In Node.js (specifically in frameworks like Express), middleware are functions that have access to the request object (`req`), the response object (`res`), and the `next` function in the application’s request-response cycle. They can modify requests, execute code, end the response, or pass control to the next middleware.

**7. What is Node.js EventEmitter?**
EventEmitter is a built-in Node.js module that facilitates communication between objects in Node. It allows you to create, fire (emit), and listen for custom events. Much of Node.js's core architecture (like HTTP requests or streams) is built on top of the EventEmitter class.

**8. Why Node.js is used in Microservice architecture and what are its benefits?**
Node.js is lightweight, fast, and uses non-blocking I/O, making it perfect for building small, decentralized services that need to communicate quickly over networks. Its NPM ecosystem allows developers to easily isolate functionalities. Benefits include easy scalability, fast startup times, and the ability to handle heavy API traffic efficiently.


## Express.js (8 Questions)

**1. How to do Cross-Origin Resource Sharing in express.js?**
You handle CORS by installing the `cors` npm package. You can then use it as global middleware by calling `app.use(cors())`. You can also pass an options object to strictly define which origins (domains), methods, and headers are permitted to access your API.

**2. What are the characteristics of global error handlers?**
A global error handler in Express is a middleware function that takes exactly four arguments: `(err, req, res, next)`. It must be placed at the very end of all route and middleware definitions. Whenever `next(error)` is called anywhere in the app, Express skips all other routes and goes straight to this handler to format and send the error response.

**3. What are the differences between app.route() and app.use()?**
`app.use()` is generally used to mount middleware functions at a specific path, meaning it will trigger for ANY HTTP method (GET, POST, etc.) matching that path. `app.route()` is used to chain different HTTP methods to a single route path, reducing code duplication (e.g., `app.route('/users').get(getUsers).post(createUser)`).

**4. What are the uses of the Next function?**
The `next` function is a callback passed to middleware. When invoked, it tells Express to pass control to the next matching middleware or route handler. If you pass an argument to it, like `next(new Error())`, Express treats the current request as an error and skips directly to the error-handling middleware.

**5. What are the advantages and disadvantages of using middleware?**
Advantages: It promotes code reusability (like authentication checks), keeps route handlers clean by extracting logic, and centralizes error handling.
Disadvantages: If not managed properly, having too many middlewares can slow down the request lifecycle, and forgetting to call `next()` will leave the request hanging indefinitely.

**6. How is JSON and URL encoded body parsing done in Express?**
Express has built-in middleware for this. You use `app.use(express.json())` to parse incoming requests with JSON payloads, and `app.use(express.urlencoded({ extended: true }))` to parse incoming requests with URL-encoded payloads (like form submissions). They attach the parsed data to `req.body`.

**7. How to create and use custom middleware in Express?**
You create a function that takes `req, res, next` as arguments. Inside the function, you write your logic (e.g., logging the request time). Finally, you must call `next()` so the request continues. You use it globally via `app.use(myCustomMiddleware)` or locally by inserting it into a specific route definition.

**8. How are static files served in Express?**
Express provides a built-in middleware function called `express.static`. By using `app.use(express.static('public'))`, Express will automatically serve images, CSS files, and JavaScript files that are located inside the 'public' directory directly to the client without needing specific routes for them.
